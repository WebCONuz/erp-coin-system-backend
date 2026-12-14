import { LOOKUP_KEYS } from '../constants/lookup-keys';
import { findForbiddenLookups } from './lookup-access';

describe('findForbiddenLookups', () => {
  it.each(['admin', 'super_admin', 'creator'])(
    '%s — hammasiga ruxsat',
    (role) => {
      expect(findForbiddenLookups(role, LOOKUP_KEYS)).toEqual([]);
    },
  );

  it("teacher — teachers va roles ga ruxsat yo'q", () => {
    expect(findForbiddenLookups('teacher', LOOKUP_KEYS)).toEqual([
      'teachers',
      'roles',
    ]);
    expect(
      findForbiddenLookups('teacher', ['groups', 'rooms', 'coinRules']),
    ).toEqual([]);
  });

  it("student — hech biriga ruxsat yo'q", () => {
    expect(findForbiddenLookups('student', ['groups', 'rooms'])).toEqual([
      'groups',
      'rooms',
    ]);
  });
});
