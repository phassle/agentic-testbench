// The rules of the shop. The random test checks them after every action.
import { always } from '@antithesishq/bombadil';
import { extract } from '@antithesishq/bombadil/browser';

// Clicks, typing, reload, back. And rules that are true for every site: no uncaught error, no page that answers 404 or 500.
export * from '@antithesishq/bombadil/browser/defaults';

const price = extract((state) => state.document.querySelector('#buy')?.textContent?.match(/[\d.]+/)?.[0] ?? '');
const orders = extract((state) => [...state.document.querySelectorAll('#orders li')].map((li) => li.textContent ?? ''));

export const theOrderCostsWhatTheButtonSays = always(() => orders.current.every((order) => order === `Cup ${price.current} EUR`));
