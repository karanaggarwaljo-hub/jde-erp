/**
 * Changing a customer's name, and adding one from a quotation (the owner, January 2027: "there is no
 * option to add or change the customer name").
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const sql = readFileSync('scripts/rename-customer.sql', 'utf8');
const route = readFileSync('app/api/local/[table]/[id]/route.ts', 'utf8');
const form = readFileSync('components/AddCustomerModal.tsx', 'utf8');

test('a new name reaches every record that carries the customer’s name', () => {
  for (const table of ['jde_customers', 'jde_invoices', 'jde_payments_received', 'jde_quotations', 'jde_invoice_writeoffs', 'jde_job_cards', 'jde_cheques', 'jde_money_entries']) {
    assert.match(sql, new RegExp(`update public\\.${table} \\w+ set (name|customer|party) = v_new`), table);
  }
  assert.doesNotMatch(sql, /set[^;]*(balance|total|paid)\s*=/, 'no money moves');
});

test('a supplier of the same name is left alone', () => {
  assert.match(sql, /party_type = 'customer'/);
  assert.match(sql, /source_type in \('invoice', 'sales_return'\)/);
});

test('only the server may call it', () => {
  assert.match(sql, /revoke all on function public\.jde_rename_customer\(text, text, text\) from public, anon, authenticated/);
});

test('a plain edit never sets the name on the customer alone', () => {
  const rename = route.indexOf('await renameCustomer(');
  const dropped = route.indexOf('delete patch.name');
  const update = route.indexOf('await updateRow(');
  assert.ok(dropped > 0 && rename > dropped && update > rename);
});

test('the name can be typed when a customer is edited', () => {
  assert.doesNotMatch(form, /id="customer-name"[^>]*disabled/);
});
