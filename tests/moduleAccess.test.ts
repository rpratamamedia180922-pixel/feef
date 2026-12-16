import assert from 'node:assert/strict';
import test from 'node:test';
import { canReadModule, type ModuleReadPermission } from '../src/lib/moduleAccess.ts';

const permissions: ModuleReadPermission[] = [
  { role_code: 'OUTLET_MANAGER', module_id: 'inventory', can_read: 1 },
  { role_code: 'CASHIER', module_id: 'pos', can_read: 1 },
  { role_code: 'CASHIER', module_id: 'reports', can_read: 0 },
  { role_code: 'CFO', module_id: 'finance', can_read: 1 },
  { role_code: 'CFO', module_id: 'treasury', can_read: 1 },
];

test('owner and super admin can preview every module', () => {
  assert.equal(canReadModule('OWNER', 'unmapped-module', []), true);
  assert.equal(canReadModule('SUPER_ADMIN', 'unmapped-module', []), true);
  assert.equal(canReadModule('OWNER', 'p1_command', [{ role_code: 'OWNER', module_id: 'p1_command', can_read: 0 }]), true);
});

test('an explicit role grant or denial takes precedence over aliases', () => {
  assert.equal(canReadModule('CASHIER', 'pos', permissions), true);
  assert.equal(canReadModule('CASHIER', 'reports', permissions), false);
  assert.equal(canReadModule('FINANCE', 'treasury', permissions), true);
  assert.equal(canReadModule('FINANCE', 'finance', [{ role_code: 'FINANCE', module_id: 'finance', can_read: 0 }, ...permissions]), false);
  assert.equal(canReadModule('OUTLET_MANAGER', 'inventory', permissions), true);
});

test('legacy aliases are used only when there is no direct permission row', () => {
  assert.equal(canReadModule('FINANCE', 'finance', permissions), true);
  assert.equal(canReadModule('CASHIER', 'finance', permissions), false);
});

test('cashier navigation omits the P1 command center even with a stale read grant', () => {
  assert.equal(
    canReadModule('CASHIER', 'p1_command', [{ role_code: 'CASHIER', module_id: 'p1_command', can_read: 1 }]),
    false,
  );
  assert.equal(canReadModule('CASHIER', 'pos', permissions), true);
});
