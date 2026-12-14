import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { QueryLookupsDto } from './query-lookups.dto';

// Global ValidationPipe bilan bir xil sozlamalar (transform + whitelist + forbidNonWhitelisted)
async function check(query: Record<string, unknown>) {
  const dto = plainToInstance(QueryLookupsDto, query);
  const errors = await validate(dto, {
    whitelist: true,
    forbidNonWhitelisted: true,
  });
  return { dto, errors };
}

describe('QueryLookupsDto', () => {
  it('vergulli qator massivga aylanadi', async () => {
    const { dto, errors } = await check({ include: 'groups, rooms,groups' });
    expect(errors).toEqual([]);
    expect(dto.include).toEqual(['groups', 'rooms']);
  });

  it("noma'lum kalit — validatsiya xatosi (400)", async () => {
    const { errors } = await check({ include: 'groups,students' });
    expect(errors).toHaveLength(1);
    expect(errors[0].property).toBe('include');
  });

  it('super_admin: tenantId bilan', async () => {
    const { errors } = await check({
      include: 'teachers',
      tenantId: '3f2c1a9e-7b1d-4c2e-9a77-5d0e8b3c1f42',
    });
    expect(errors).toEqual([]);
  });
});
