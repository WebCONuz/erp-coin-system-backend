import { Injectable } from '@nestjs/common';
import { Prisma } from 'src/generated/prisma/client';
import {
  EvaluationMode,
  NotificationType,
  PurchaseStatus,
  TelegramLinkKind,
} from 'src/generated/prisma/enums';
import { toDateString } from 'src/common/utils/tenant-time';
import { ACTIVE_STUDENT_WHERE } from 'src/common/utils/user-role-checks';
import {
  enabledTypes,
  isTenantTypeEnabled,
} from 'src/notifications/utils/notification-settings';
import { messages } from '../i18n';
import {
  buildSessionCheckMessage,
  SessionCheckState,
  SessionCheckView,
} from './session-check';
import {
  buildPurchaseMessage,
  buildPurchaseStatusMessage,
  InlineKeyboard,
  purchaseKeyboard,
  PurchaseView,
} from './purchase';

export interface DispatchMessage {
  accountId: string;
  text: string;
  replyMarkup: InlineKeyboard | null;
}

export interface DispatchResult {
  state: SessionCheckState | { status: PurchaseStatus };
  messages: DispatchMessage[];
}

const ACTIVE_TENANT = { isActive: true, isDeleted: false } as const;

/**
 * Navbatdagi hodisadan joriy DB holati bo'yicha xabarlar yasaydi. Hodisa eskirgan bo'lsa
 * (sessiya o'chirilgan, o'quvchi arxivlangan, xarid allaqachon ko'rib chiqilgan) — null.
 */
@Injectable()
export class TelegramRenderService {
  async sessionCheck(
    db: Prisma.TransactionClient,
    n: { tenantId: string; sessionId: string; studentId: string },
    isCorrection: boolean,
  ): Promise<DispatchResult | null> {
    // Interaktiv tx ichida so'rovlar ketma-ket (bitta ulanish)
    const session = await db.session.findFirst({
      where: {
        id: n.sessionId,
        tenantId: n.tenantId,
        isDeleted: false,
        tenant: ACTIVE_TENANT,
      },
      select: {
        sessionDate: true,
        startTime: true,
        sessionType: true,
        evaluationMode: true,
        maxScore: true,
        subject: { select: { name: true } },
        group: { select: { name: true } },
        tenant: { select: { name: true } },
      },
    });
    const record = await db.attendanceRecord.findFirst({
      where: {
        sessionId: n.sessionId,
        studentId: n.studentId,
        isDeleted: false,
      },
      select: {
        status: true,
        isPresent: true,
        homeworkDone: true,
        score: true,
      },
    });
    const student = await db.user.findFirst({
      where: { id: n.studentId, tenantId: n.tenantId, ...ACTIVE_STUDENT_WHERE },
      select: { fullName: true },
    });
    if (!session || !record || !student) return null;

    let state: SessionCheckState;
    if (session.evaluationMode === EvaluationMode.scored) {
      state = {
        mode: 'scored',
        isPresent: record.isPresent,
        score: record.isPresent ? record.score : null,
      };
    } else {
      // Darsda hech kimga "bajardi" qo'yilmagan bo'lsa — uy vazifasi berilmagan deb hisoblanadi
      // (aks holda vazifa yuritmaydigan markazda har darsdan keyin "bajarilmagan" ketardi)
      const homeworkTracked =
        (await db.attendanceRecord.count({
          where: {
            sessionId: n.sessionId,
            isDeleted: false,
            homeworkDone: true,
          },
        })) > 0;
      state = {
        mode: 'attendance',
        status: record.status,
        homework: homeworkTracked ? record.homeworkDone : null,
      };
    }

    const links = await db.telegramLink.findMany({
      where: {
        tenantId: n.tenantId,
        userId: n.studentId,
        kind: TelegramLinkKind.parent,
        isDeleted: false,
        account: { isBlocked: false },
      },
      select: {
        accountId: true,
        preferences: { select: { type: true, enabled: true } },
      },
    });
    const tenantSettings = await this.tenantSettings(db, n.tenantId);

    const view: SessionCheckView = {
      state,
      tenantName: session.tenant.name,
      studentName: student.fullName,
      title: session.subject?.name ?? session.group.name,
      sessionDate: toDateString(session.sessionDate),
      startTime: session.startTime,
      sessionType: session.sessionType,
      maxScore: session.maxScore,
    };
    const t = messages();

    const result: DispatchMessage[] = [];
    for (const link of links) {
      const enabled = enabledTypes('parent', tenantSettings, link.preferences);
      const text = buildSessionCheckMessage(view, enabled, isCorrection, t);
      if (text) {
        result.push({ accountId: link.accountId, text, replyMarkup: null });
      }
    }
    return { state, messages: result };
  }

  async purchaseNew(
    db: Prisma.TransactionClient,
    n: { tenantId: string; purchaseId: string },
  ): Promise<DispatchResult | null> {
    const view = await this.purchaseView(db, n.purchaseId, n.tenantId);
    // Admin panelda ko'rib chiqib bo'lgan — xabar kerak emas
    if (!view || view.status !== PurchaseStatus.pending) return null;

    const tenantSettings = await this.tenantSettings(db, n.tenantId);
    if (!isTenantTypeEnabled(NotificationType.purchase_new, tenantSettings)) {
      return { state: { status: view.status }, messages: [] };
    }

    const links = await db.telegramLink.findMany({
      where: {
        tenantId: n.tenantId,
        kind: TelegramLinkKind.admin,
        isDeleted: false,
        account: { isBlocked: false },
        user: { isActive: true, isDeleted: false, role: { name: 'admin' } },
      },
      select: { accountId: true },
    });

    const t = messages();
    const text = buildPurchaseMessage(view, t);
    const replyMarkup = purchaseKeyboard(view, t);
    return {
      state: { status: view.status },
      messages: links.map((l) => ({
        accountId: l.accountId,
        text,
        replyMarkup,
      })),
    };
  }

  // Ota-onaga xarid holati: holat har o'zgarganda joriysi yuboriladi
  async purchaseStatus(
    db: Prisma.TransactionClient,
    n: { tenantId: string; purchaseId: string; studentId: string },
  ): Promise<DispatchResult | null> {
    const view = await this.purchaseView(db, n.purchaseId, n.tenantId);
    if (!view) return null;
    const student = await db.user.findFirst({
      where: { id: n.studentId, tenantId: n.tenantId, ...ACTIVE_STUDENT_WHERE },
      select: { id: true },
    });
    if (!student) return null;

    const links = await db.telegramLink.findMany({
      where: {
        tenantId: n.tenantId,
        userId: n.studentId,
        kind: TelegramLinkKind.parent,
        isDeleted: false,
        account: { isBlocked: false },
      },
      select: {
        accountId: true,
        preferences: { select: { type: true, enabled: true } },
      },
    });
    const tenantSettings = await this.tenantSettings(db, n.tenantId);

    const text = buildPurchaseStatusMessage(view, messages());
    return {
      state: { status: view.status },
      messages: links
        .filter((l) =>
          enabledTypes('parent', tenantSettings, l.preferences).has(
            NotificationType.purchase_status,
          ),
        )
        .map((l) => ({ accountId: l.accountId, text, replyMarkup: null })),
    };
  }

  async purchaseView(
    db: Prisma.TransactionClient,
    purchaseId: string,
    tenantId?: string,
  ): Promise<PurchaseView | null> {
    const p = await db.purchase.findFirst({
      where: {
        id: purchaseId,
        isDeleted: false,
        ...(tenantId ? { tenantId } : {}),
        tenant: ACTIVE_TENANT,
      },
      select: {
        id: true,
        coinSpent: true,
        status: true,
        tenant: { select: { name: true } },
        student: { select: { fullName: true } },
        reward: { select: { title: true } },
        approvedBy: { select: { fullName: true } },
        deliveredBy: { select: { fullName: true } },
      },
    });
    if (!p) return null;
    return {
      id: p.id,
      tenantName: p.tenant.name,
      studentName: p.student.fullName,
      rewardTitle: p.reward.title,
      coinSpent: p.coinSpent,
      status: p.status,
      actorName:
        p.status === PurchaseStatus.delivered
          ? (p.deliveredBy?.fullName ?? null)
          : p.status === PurchaseStatus.approved
            ? (p.approvedBy?.fullName ?? null)
            : null,
    };
  }

  private tenantSettings(db: Prisma.TransactionClient, tenantId: string) {
    return db.tenantNotificationSetting.findMany({
      where: { tenantId },
      select: { type: true, enabled: true },
    });
  }
}
