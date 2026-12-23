import assert from 'node:assert/strict';
import test from 'node:test';
import { greeting, money } from './page.mjs';

test('money has two decimals', () => assert.equal(money(1950), '19.50 EUR'));
test('the greeting has the name', () => assert.equal(greeting(new URLSearchParams('name=Alice')), 'Welcome, Alice!'));
