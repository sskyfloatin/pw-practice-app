import { test, expect } from '@playwright/test';

// 1. test with some problems. Try to figure out the problems and fix them. 
test('dashboard displays portfolio balance', async ({ page }) => {
    await page.route('**/api/portfolio', async (route) => {
        await new Promise((r) => setTimeout(r, 2000)); //unnecessary timeout wait
        await route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify({ balance: 12500.5 }),
        });
    });

    await page.goto('/dashboard');
    expect(await page.getByTestId('balance').textContent()).toBe('$12,500.50'); // This assertion will fail because the balance is not yet updated due to the delay in the API response
});

// Fixed test. 
// 1. Removed the unnesasary timeout
// 2. Used the built-in retry mechanism of expect. 
test('dashboard displays portfolio balance', async({page}) => {
    await page.route('**/api/portfolio', async (route) => {
        await route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify({balance: 12500.5 }),
        })
    })
    await page.goto('/dashboard');
    await expect(page.getByTestId('balance')).toHaveText('$12,500.50');
})

//2. Find the problems in the test and try to fix them
test('submitting transfer sends POST request and shows receipt', async ({ page }) => {
    await page.goto('/transfer');
    await page.getByLabel('Amount').fill('250');

    await page.getByRole('button', { name: 'Send' }).click();// race condition hidden here 
    //backend might respond very quickly and the waitForResponse method might be skipped and timeut after 30 sec. 
    // So we need to add listener (waiter) before the click button action
    const response = await page.waitForResponse('**/api/transfers');

    expect(response.status()).toBe(201);
    await expect(page.getByText('Transfer completed')).toBeVisible();
});

//Fixed version of the test -> Promise.all()
test('submitting transfer sends POST request and shows receipt', async ({ page }) => {
    await page.goto('/transfer');
    await page.getByLabel('Amount').fill('250');

    const [response] = await Promise.all([
        page.waitForResponse(
            (res) => res.url().includes('/api/transfers') && res.request().method() === 'POST' //prepare to listen for the response from POST API request before clicking Send button
        ),
        page.getByRole('button', { name: 'Send' }).click(),
    ]);

    expect(response.status()).toBe(201);
    await expect(page.getByText('Transfer completed')).toBeVisible();
});



// 3. Fix the problem in test. 
// 
test('delete beneficiary from account', async ({ page, request }) => {
    const created = await request.post('/api/beneficiaries', {
        data: { name: 'Olena Koval', iban: 'PL61109010140000071219812874' },
    });
    const { id } = await created.json();// missing check for response to be successful

    await page.goto('/beneficiaries');
    const row = page.locator('tr').filter({ hasText: 'Olena Koval' });//hardcoded test data. Can me issue for parallel test
    await row.locator('button').first().click(); // fragile locator of the Delete button. first can be Edit, View etc

    await expect(row).toHaveCount(0);

    const check = await request.get(`/api/beneficiaries/${id}`);
    expect(check.status()).toBe(404);
});

// Fixed test 
test('delete beneficiary from account', async ({ page, request }) => {
    const created = await request.post('/api/beneficiaries', {
        data: { name: 'Olena Koval', iban: 'PL61109010140000071219812874' },
    });
    expect(created.status).toBe(201);// wait for beneficiary to be created  
    const { id } = await created.json();

    await page.goto('/beneficiaries');
    const row = page.locator('tr').filter({ hasText: 'Olena Koval' }); 
    await row.getByRole('button', {name: 'Delete'}).click(); // fixed the fragile locator 

    await expect(row).toHaveCount(0);

    const check = await request.get(`/api/beneficiaries/${id}`);
    expect(check.status()).toBe(404);
});
// add unique name like Olena Koval ${Date.now()} so that parallel test is not affected by same test data
// add cleanup data helper to delete all test data if test fails or passes
//


// 4. Fix the problem in test
test('filter transactions by status', async ({ page }) => {
    await page.goto('/transactions');
    await page.getByLabel('Status').selectOption('FAILED');

    const statuses = await page.locator('.tx-status').allInnerTexts(); // this could be too fast to return all statuses 
    for (const s of statuses) {
        expect(s.trim()).toBe('FAILED'); // waiter without auto retry 
    }
});

// Fixed by adding auto retry and waiting for a FAILED state before asserting
test('filter transactions by status', async ({ page }) => {
    await page.goto('/transactions');
    await page.getByLabel('Status').selectOption('FAILED');

    //Auto wait for FAILED status to appear in the table before assert 
    const statuses = page.locator('.tx-status');
    await expect(statuses.first()).toBeVisible(); //wait for the first row to become visible

    for (const status of await statuses.all()) {
        await expect(status).toHaveText('FAILED'); // Ensure all rows are FAILED with auto retry 
    }
});


// 5. Fix the problem in test (waitForEvent) wait for popup
test('download monthly statement pdf and open help in new tab', async ({ page }) => {
    await page.goto('/statements');

    const downloadPromise = page.waitForEvent('download');//event listener works correct here, before the click action
    await page.getByRole('button', { name: 'Download PDF' }).click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toContain('statement');

    await page.getByRole('link', { name: 'Need help?' }).click();//race conditin here
    const newPage = await page.waitForEvent('popup');// no before wait for popup to open
    await newPage.waitForLoadState();
    await expect(newPage).toHaveURL(/help/);
});

// 5. Fixed version
test('download monthly statement pdf and open help in new tab', async ({ page }) => {
    await page.goto('/statements');

    const downloadPromise = page.waitForEvent('download');// event listener before is already correct 
    await page.getByRole('button', { name: 'Download PDF' }).click();//
    const download = await downloadPromise;//wait for the download event to complete
    expect(download.suggestedFilename()).toContain('statement');

    const [newPage] = await Promise.all([
        page.waitForEvent('popup'), 
        page.getByRole('link', {name: 'Need help?'}).click()
    ])

    await newPage.waitForLoadState();
    await expect(newPage).toHaveURL(/help/);
});
