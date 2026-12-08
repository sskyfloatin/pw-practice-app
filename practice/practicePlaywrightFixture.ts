import { test as base, expect } from '@playwright/test';

type Fixtures = {
    createdAccountId: string;
};

export const test = base.extend<Fixtures>({
    createdAccountId: async ({ request }, use) => {
        const res = await request.post('/api/accounts', {//request can fail and return 400, 401 etc
            data: { currency: 'USD', balance: 1000 },
        });
        // no added check that response is successful
        expect(res.status(), 'Failed to create account').toBe(201); //added check for successful response
        
        const { id } = await res.json();

        await use(id);

        await request.delete(`/api/accounts/${id}`);// delete operation can fail so we need to add check for successful response
        const delRes = await request.delete(`/api/accounts/${id}`); // so here we store the response 
        expect([200, 204, 404]).toContain(delRes.status()); // and check allowed status for delete operation
    },
});

test('withdraw funds from account', async ({ page, createdAccountId }) => {
    await page.goto(`/accounts/${createdAccountId}`);
    await page.getByLabel('Amount').fill('200');
    await page.getByRole('button', { name: 'Withdraw' }).click();

    await expect(page.getByTestId('balance')).toHaveText('$800.00');
});