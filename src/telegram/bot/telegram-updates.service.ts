import { Injectable, Logger } from '@nestjs/common';
import { Bot, InlineKeyboard, Keyboard } from 'grammy';
import { TelegramLinkKind } from 'src/generated/prisma/enums';
import { MAX_PARENTS_PER_STUDENT } from '../constants/telegram';
import { messages } from '../i18n';
import {
  LinkError,
  TelegramLinksService,
} from '../links/telegram-links.service';
import {
  PreferencesView,
  TelegramPreferencesService,
} from '../links/telegram-preferences.service';
import { callbackData, parseCallbackData } from '../utils/callback-data';
import { BotContext } from './bot-context';
import { PurchaseActionsService } from './purchase-actions.service';

/**
 * Bot buyruqlari va tugmalari. Faqat shaxsiy chat; guruh/kanal update'lari e'tiborsiz.
 * Har bir handler xatoda foydalanuvchiga umumiy xabar beradi, tafsilot — logda.
 */
@Injectable()
export class TelegramUpdatesService {
  private readonly logger = new Logger(TelegramUpdatesService.name);

  constructor(
    private readonly links: TelegramLinksService,
    private readonly preferences: TelegramPreferencesService,
    private readonly purchaseActions: PurchaseActionsService,
  ) {}

  register(bot: Bot<BotContext>) {
    // Akkaunt — har bir shaxsiy update'da
    bot.use(async (ctx, next) => {
      if (ctx.chat && ctx.chat.type !== 'private') return;
      if (!ctx.from || ctx.from.is_bot) return;
      ctx.account = await this.links.touchAccount(ctx.from);
      await next();
    });

    bot.command('start', (ctx) => this.safe(ctx, () => this.onStart(ctx)));
    bot.command('farzandlarim', (ctx) =>
      this.safe(ctx, () => this.onChildren(ctx)),
    );
    bot.command('sozlamalar', (ctx) =>
      this.safe(ctx, () => this.onSettings(ctx)),
    );
    bot.command('uzish', (ctx) => this.safe(ctx, () => this.onUnlink(ctx)));
    bot.command('yordam', (ctx) => ctx.reply(messages().help));
    bot.on('message:contact', (ctx) =>
      this.safe(ctx, () => this.onContact(ctx)),
    );
    bot.on('callback_query:data', (ctx) =>
      this.safe(ctx, () => this.onCallback(ctx)),
    );
    // Foydalanuvchi botni bloklasa/blokdan chiqarsa
    bot.on('my_chat_member', (ctx) =>
      this.links.setBlocked(
        ctx.account.id,
        ctx.myChatMember.new_chat_member.status === 'kicked',
      ),
    );
    bot.on('message', (ctx) => ctx.reply(messages().unknown));
  }

  private async safe(ctx: BotContext, fn: () => Promise<unknown>) {
    try {
      await fn();
    } catch (err) {
      this.logger.error(
        `Telegram handler xatosi: ${err instanceof Error ? err.message : String(err)}`,
      );
      const text = messages().errors.generic;
      if (ctx.callbackQuery) {
        await ctx
          .answerCallbackQuery({ text, show_alert: true })
          .catch(() => undefined);
      } else {
        await ctx.reply(text).catch(() => undefined);
      }
    }
  }

  private async onStart(ctx: BotContext) {
    const t = messages();
    const payload = typeof ctx.match === 'string' ? ctx.match.trim() : '';

    if (payload) {
      try {
        const res = await this.links.consumeToken(ctx.account, payload);
        await ctx.reply(
          res.kind === TelegramLinkKind.parent
            ? t.link.parentLinked(res.name, res.tenantName)
            : t.link.adminLinked(res.name, res.tenantName),
          { parse_mode: 'HTML', reply_markup: { remove_keyboard: true } },
        );
      } catch (err) {
        if (!(err instanceof LinkError)) throw err;
        await ctx.reply(
          err.code === 'limit'
            ? t.link.limit(MAX_PARENTS_PER_STUDENT)
            : err.code === 'inactive'
              ? t.link.inactive
              : t.link.invalidToken,
        );
      }
      return;
    }

    // Raqamni ulashish tugmasi ulangan foydalanuvchiga ham chiqadi: keyinchalik shu raqamga
    // yozilgan yangi farzandlar qayta ulashganda qo'shiladi
    const contactKeyboard = new Keyboard()
      .requestContact(t.start.shareContactButton)
      .resized()
      .oneTime();
    const active = await this.links.activeLinks(ctx.account.id);
    if (active.length) {
      await ctx.reply(t.start.welcomeBack(active.map(toItem)), {
        parse_mode: 'HTML',
        reply_markup: contactKeyboard,
      });
      return;
    }
    await ctx.reply(t.start.welcome, { reply_markup: contactKeyboard });
  }

  private async onContact(ctx: BotContext) {
    const t = messages();
    const contact = ctx.message!.contact!;
    const res = await this.links.linkByPhone(ctx.account, contact);
    const removeKeyboard = { reply_markup: { remove_keyboard: true as const } };

    if (res.kind === 'notOwn') return ctx.reply(t.link.phoneNotOwn);
    if (res.kind === 'invalid')
      return ctx.reply(t.link.phoneInvalid, removeKeyboard);
    if (res.kind === 'notFound')
      return ctx.reply(t.link.phoneNotFound, removeKeyboard);

    if (res.linked.length) {
      await ctx.reply(t.link.phoneLinked(res.linked), {
        parse_mode: 'HTML',
        ...removeKeyboard,
      });
    }
    if (res.limited.length) {
      await ctx.reply(
        t.link.phoneLimited(res.limited, MAX_PARENTS_PER_STUDENT),
        {
          parse_mode: 'HTML',
          ...removeKeyboard,
        },
      );
    }
    if (res.adminRequests.length) {
      await ctx.reply(t.link.adminRequested(res.adminRequests), {
        parse_mode: 'HTML',
        ...removeKeyboard,
      });
    }
  }

  private async onChildren(ctx: BotContext) {
    const t = messages();
    const links = await this.links.activeLinks(
      ctx.account.id,
      TelegramLinkKind.parent,
    );
    await ctx.reply(
      links.length ? t.children.list(links.map(toItem)) : t.children.none,
      {
        parse_mode: 'HTML',
      },
    );
  }

  private async onSettings(ctx: BotContext) {
    const t = messages();
    const links = await this.links.activeLinks(
      ctx.account.id,
      TelegramLinkKind.parent,
    );
    if (!links.length) return ctx.reply(t.settings.noParentLinks);

    if (links.length === 1) {
      const view = await this.preferences.view(ctx.account.id, links[0].id);
      if (!view) return ctx.reply(t.settings.notFound);
      return ctx.reply(...this.settingsMessage(view));
    }

    const kb = new InlineKeyboard();
    for (const link of links) {
      kb.text(
        `${link.user.fullName} — ${link.tenant.name}`,
        callbackData.prefShow(link.id),
      ).row();
    }
    await ctx.reply(t.settings.chooseChild, { reply_markup: kb });
  }

  private async onUnlink(ctx: BotContext) {
    const t = messages();
    const links = await this.links.activeLinks(ctx.account.id);
    if (!links.length) return ctx.reply(t.unlink.none);

    const kb = new InlineKeyboard();
    for (const link of links) {
      kb.text(linkLabel(link), callbackData.unlinkAsk(link.id)).row();
    }
    await ctx.reply(t.unlink.choose, { reply_markup: kb });
  }

  private async onCallback(ctx: BotContext) {
    const t = messages();
    const parsed = parseCallbackData(ctx.callbackQuery!.data!);
    if (!parsed) return ctx.answerCallbackQuery();
    const accountId = ctx.account.id;

    switch (parsed.kind) {
      case 'purchase': {
        const msg = ctx.callbackQuery!.message;
        const reply = await this.purchaseActions.handle(
          accountId,
          parsed.action,
          parsed.purchaseId,
          ctx.api,
          msg ? { chatId: msg.chat.id, messageId: msg.message_id } : null,
        );
        if (reply.text) {
          await ctx
            .editMessageText(reply.text, {
              parse_mode: 'HTML',
              reply_markup: reply.replyMarkup ?? undefined,
            })
            .catch(() => undefined);
        }
        return ctx.answerCallbackQuery({
          text: reply.answer || undefined,
          show_alert: reply.alert,
        });
      }

      case 'prefShow':
      case 'prefToggle': {
        const view =
          parsed.kind === 'prefShow'
            ? await this.preferences.view(accountId, parsed.linkId)
            : await this.preferences.toggle(
                accountId,
                parsed.linkId,
                parsed.type,
              );
        if (!view) {
          return ctx.answerCallbackQuery({
            text: t.settings.notFound,
            show_alert: true,
          });
        }
        const [text, extra] = this.settingsMessage(view);
        await ctx.editMessageText(text, extra).catch(() => undefined);
        return ctx.answerCallbackQuery(
          parsed.kind === 'prefToggle' ? { text: t.settings.saved } : undefined,
        );
      }

      case 'unlinkAsk': {
        const link = await this.links.findActiveLink(accountId, parsed.linkId);
        if (!link)
          return ctx.answerCallbackQuery({ text: t.settings.notFound });
        await ctx.editMessageText(t.unlink.confirm(linkLabel(link)), {
          reply_markup: new InlineKeyboard()
            .text(t.unlink.yes, callbackData.unlinkYes(link.id))
            .text(t.unlink.no, callbackData.unlinkNo()),
        });
        return ctx.answerCallbackQuery();
      }

      case 'unlinkYes': {
        const done = await this.links.unlink(accountId, parsed.linkId);
        await ctx.editMessageText(done ? t.unlink.done : t.settings.notFound);
        return ctx.answerCallbackQuery();
      }

      case 'unlinkNo':
        await ctx.editMessageText(t.unlink.cancelled);
        return ctx.answerCallbackQuery();
    }
  }

  private settingsMessage(
    view: PreferencesView,
  ): [string, { parse_mode: 'HTML'; reply_markup?: InlineKeyboard }] {
    const t = messages();
    const title = t.settings.title(view.studentName, view.tenantName);
    if (!view.items.length) {
      return [
        `${title}\n\n${t.settings.allDisabledByTenant}`,
        { parse_mode: 'HTML' },
      ];
    }
    const kb = new InlineKeyboard();
    for (const item of view.items) {
      kb.text(
        `${item.enabled ? '✅' : '❌'} ${t.notificationTypes[item.type]}`,
        callbackData.prefToggle(view.linkId, item.type),
      ).row();
    }
    return [title, { parse_mode: 'HTML', reply_markup: kb }];
  }
}

interface LinkSummary {
  kind: TelegramLinkKind;
  user: { fullName: string };
  tenant: { name: string };
}

function toItem(link: LinkSummary) {
  return { name: link.user.fullName, tenantName: link.tenant.name };
}

// Tugma matni (HTML emas — escape kerak emas)
function linkLabel(link: LinkSummary): string {
  const t = messages();
  return link.kind === TelegramLinkKind.admin
    ? t.unlink.adminItem(link.tenant.name)
    : t.unlink.parentItem(link.user.fullName, link.tenant.name);
}
