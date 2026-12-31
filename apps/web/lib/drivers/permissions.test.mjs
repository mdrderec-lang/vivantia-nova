/**
 * RBAC matrix tests (Part 10) — zero new dependencies.
 * Run: node --test apps/web/lib/drivers/permissions.test.mjs
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  access,
  can,
  isLimited,
  maskIban,
  maskIqama,
  maskMoney,
  PERMISSION_MATRIX,
} from './permissions.ts';

test('matrix covers all 25 Part 10 permissions × 4 roles', () => {
  const perms = Object.keys(PERMISSION_MATRIX);
  assert.equal(perms.length, 25);
  for (const p of perms) {
    assert.deepEqual(Object.keys(PERMISSION_MATRIX[p]).sort(), [
      'accountant',
      'admin',
      'general_manager',
      'supervisor',
    ]);
  }
});

test('Supervisor: no salary, IBAN, full iqama, create, export, approve', () => {
  for (const p of [
    'view_salary',
    'view_iban',
    'view_full_iqama',
    'create_driver',
    'bulk_export_drivers',
    'export_payroll',
    'approve_deductions',
    'approve_payroll',
    'calculate_payroll',
    'view_audit_log',
    'suspend_driver',
    'restore_archived_driver',
  ]) {
    assert.equal(can('supervisor', p), false, p);
  }
  // …but operational access remains, with limited payroll-period/edit.
  for (const p of [
    'view_driver_list',
    'upload_documents',
    'download_documents',
    'assign_vehicle',
    'add_violations',
  ]) {
    assert.equal(can('supervisor', p), true, p);
  }
  assert.equal(isLimited('supervisor', 'view_payroll_period'), true);
  assert.equal(isLimited('supervisor', 'edit_driver'), true);
  assert.equal(can('supervisor', 'view_payroll_period'), false);
});

test('Accountant: approves deductions + calculates, not payroll/create', () => {
  assert.equal(can('accountant', 'approve_deductions'), true);
  assert.equal(can('accountant', 'calculate_payroll'), true);
  assert.equal(can('accountant', 'view_salary'), true);
  assert.equal(can('accountant', 'view_iban'), true);
  assert.equal(can('accountant', 'export_payroll'), true);
  for (const p of [
    'approve_payroll',
    'create_driver',
    'edit_driver',
    'view_full_iqama',
    'view_audit_log',
    'upload_documents',
    'manage_payroll_rules',
    'restore_archived_driver',
  ]) {
    assert.equal(can('accountant', p), false, p);
  }
  assert.equal(isLimited('accountant', 'bulk_export_drivers'), true);
});

test('Admin: everything except restore-archived; GM: everything', () => {
  for (const p of Object.keys(PERMISSION_MATRIX)) {
    assert.equal(can('general_manager', p), true, `GM ${p}`);
    assert.equal(
      can('admin', p),
      p !== 'restore_archived_driver',
      `Admin ${p}`,
    );
  }
  assert.equal(access('admin', 'restore_archived_driver'), 'no');
});

test('masking: iqama / IBAN / money follow the matrix', () => {
  assert.equal(maskIqama('2000000101', 'admin'), '2000000101');
  assert.equal(maskIqama('2000000101', 'general_manager'), '2000000101');
  assert.equal(maskIqama('2000000101', 'supervisor'), '2••••••101');
  assert.equal(maskIqama('2000000101', 'accountant'), '2••••••101');

  const iban = 'SA00 0000 0000 0000 0000 0101';
  assert.equal(maskIban(iban, 'accountant'), iban);
  assert.ok(!maskIban(iban, 'supervisor').includes('0000 0000'));

  const fmt = (n) => `${n} SAR`;
  assert.equal(maskMoney(2000, 'accountant', fmt), '2000 SAR');
  assert.equal(maskMoney(2000, 'supervisor', fmt), '••••••');
});
