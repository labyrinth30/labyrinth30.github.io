import { test, expect } from '@playwright/test';

const caseCounts = { gguk: 3, purple: 7, moit: 3 };

for (const [project, caseCount] of Object.entries(caseCounts)) {
  test(`project card opens ${project}`, async ({ page }) => {
    await page.goto('./');
    await page.locator(`.project-card[href$="/${project}/"]`).click();
    await expect(page).toHaveURL(new RegExp(`/projects/${project}/$`));
    await expect(page.locator('.case-study')).toHaveCount(caseCount);
  });
  test(`${project} direct URL survives reload`, async ({ page }) => {
    await page.goto(`projects/${project}/`);
    await page.reload();
    await expect(page.locator('h1')).toContainText(new RegExp(project, 'i'));
    await expect(page.locator('.diagram-frame img')).toHaveCount(caseCount);
    expect(await page.locator('.diagram-frame img').evaluateAll(images => images.every(image => image.complete && image.naturalWidth > 0))).toBe(true);
  });
}

test('mobile table of contents navigates and closes', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('projects/gguk/');
  await page.locator('.project-toc summary').click();
  const link = page.locator('.project-toc a').last();
  const anchor = await link.getAttribute('href');
  await link.click();
  await expect(page).toHaveURL(new RegExp(`${anchor}$`));
  await expect(page.locator('.project-toc details')).not.toHaveAttribute('open');
});

test('Escape closes diagram and returns focus', async ({ page }) => {
  await page.goto('projects/gguk/');
  const opener = page.locator('.diagram-open').first();
  await opener.click();
  await expect(page.locator('dialog[open]')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('dialog[open]')).toHaveCount(0);
  await expect(opener).toBeFocused();
});

test('content and original diagram work without JavaScript', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ javaScriptEnabled: false, baseURL });
  const page = await context.newPage();
  await page.goto('projects/purple/');
  await expect(page.locator('.case-study')).toHaveCount(caseCounts.purple);
  await page.locator('.diagram-open').first().click();
  await expect(page).toHaveURL(/\/diagrams\/query.svg$/);
  await expect(page.locator('svg')).toBeVisible();
  await context.close();
});

test('PDF link returns a real PDF', async ({ page, request }) => {
  await page.goto('./');
  const href = await page.locator('a[href$="younha-portfolio.pdf"]').first().getAttribute('href');
  expect(href).toBeTruthy();
  const response = await request.get(href);
  expect(response.status()).toBe(200);
  expect(response.headers()['content-type']).toContain('application/pdf');
  expect((await response.body()).subarray(0, 5).toString()).toBe('%PDF-');
});

test('unknown route returns 404 and a working home link', async ({ page }) => {
  const response = await page.goto('missing-verification-route/');
  expect(response.status()).toBe(404);
  await page.locator('main a[href="/"]').click();
  await expect(page.locator('.project-card')).toHaveCount(3);
});

for (const width of [320, 390, 1440]) {
  for (const route of ['./', 'projects/gguk/', 'projects/purple/', 'projects/moit/']) {
    test(`${route} has no viewport overflow at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 1000 });
      await page.goto(route);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    });
  }
}

test('desktop TOC numbers remain on one line', async ({ page }) => {
  await page.goto('projects/gguk/');
  const labels = await page.locator('.project-toc .mono').evaluateAll(elements => elements.map(element => ({ height: element.getBoundingClientRect().height, lineHeight: Number.parseFloat(getComputedStyle(element).lineHeight) })));
  expect(labels).toHaveLength(3);
  for (const label of labels) expect(label.height).toBeLessThanOrEqual(label.lineHeight + 1);
});


test('GGUK and Purple Academy link to their public pages', async ({ page }) => {
  await page.goto('projects/gguk/');
  const link = page.locator('.project-links a[href="https://play.google.com/store/apps/details?id=com.mino.gguk"]');
  await expect(link).toBeVisible();
  await expect(link).toContainText('Google Play');
  await page.goto('projects/purple/');
  await expect(page.locator('.project-links a')).toHaveAttribute('href', 'https://www.purpleacademy.co.kr/');
});

const editionCases = [
  { home: './', prefix: '/', order: ['purple', 'moit', 'gguk'], names: ['Purple Academy', 'MOIT', 'GGUK'] },
  { home: 'portfolio/', prefix: '/portfolio/', order: ['gguk', 'purple', 'moit'], names: ['GGUK', 'Purple Academy', 'MOIT'] },
];

for (const edition of editionCases) {
  test(`${edition.prefix} lists ${edition.names[0]} as project 01`, async ({ page }) => {
    await page.goto(edition.home);
    const cards = page.locator('.project-card');
    await expect(cards).toHaveCount(3);
    for (const [index, id] of edition.order.entries()) {
      await expect(cards.nth(index)).toHaveAttribute('href', `${edition.prefix}projects/${id}/`);
      await expect(cards.nth(index).locator('.card-label .mono')).toHaveText(`/0${index + 1}`);
    }
    await expect(page.locator('.wordmark')).toHaveAttribute('href', edition.prefix);
    await expect(page.locator('nav a[href$="younha-portfolio.pdf"]')).toHaveAttribute('href', `${edition.prefix}downloads/younha-portfolio.pdf`);
  });

  test(`${edition.prefix} project pages keep their edition numbering and links`, async ({ page }) => {
    for (const [index, id] of edition.order.entries()) {
      await page.goto(`${edition.home}projects/${id}/`);
      await expect(page.locator('.project-header .eyebrow')).toContainText(`PROJECT 0${index + 1}`);
      await expect(page.locator('.back-link')).toHaveAttribute('href', `${edition.prefix}#projects`);
      const next = edition.order[(index + 1) % edition.order.length];
      await expect(page.locator('.next-project')).toHaveAttribute('href', `${edition.prefix}projects/${next}/`);
    }
  });

  test(`${edition.prefix} print view and PDF follow the edition order`, async ({ page, request }) => {
    await page.goto(`${edition.home}print/`);
    await expect(page.locator('.print-project h1')).toHaveText(edition.names.map(name => new RegExp(`^${name}`)));
    await expect(page.locator(".print-intro a")).toHaveCount(0);
    const response = await request.get(`${edition.home}downloads/younha-portfolio.pdf`);
    expect(response.status()).toBe(200);
    expect((await response.body()).subarray(0, 5).toString()).toBe('%PDF-');
  });
}

for (const width of [320, 1440]) {
  test(`portfolio/ edition has no viewport overflow at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 1000 });
    await page.goto('portfolio/');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  });
}

test('activities section lists other work on both editions and in print', async ({ page }) => {
  for (const route of ['./', 'portfolio/', 'print/']) {
    await page.goto(route);
    const groups = page.locator('#activities .activity-group h3');
    await expect(groups).toHaveText(['OTHER PROJECT', 'COMMUNITY', 'STUDY', 'PRESENTATION', 'WRITING']);
    await expect(page.locator('#activities a[href="https://github.com/mash-up-kr/HGDGDS-Node"]')).toBeVisible();
    await expect(page.locator('#activities a[href="https://github.com/labyrinth30/Core-JS-Study"]')).toBeVisible();
    await expect(page.locator('#activities .is-emphasis')).toContainText('파트장');
  }
});

test('multi-sentence descriptions break into one line per sentence', async ({ page }) => {
  await page.goto('./');
  const kokkok = page.locator('#activities li', { hasText: 'KOKKOK' }).locator('p .sentence');
  await expect(kokkok).toHaveCount(2);
  await expect(kokkok.first()).toHaveText('친구들과 예약 일정을 공유하고 준비 상태부터 성공 여부까지 같이 확인하는 앱.');
  const tops = await kokkok.evaluateAll(spans => spans.map(span => span.getBoundingClientRect().top));
  expect(tops[1]).toBeGreaterThan(tops[0]);
  await page.goto('projects/gguk/');
  await expect(page.locator('.project-scope .sentence').last()).toHaveText('사례의 테스트 건수와 측정값은 당시 PR·개발 기록 기준입니다.');
});

test('project highlights summarize each case and link to it', async ({ page }) => {
  for (const [project, count] of Object.entries({ gguk: 3, purple: 7, moit: 3 })) {
    await page.goto(`projects/${project}/`);
    const links = page.locator('.project-highlights li a');
    await expect(links).toHaveCount(count);
    await expect(page.locator('.project-highlights strong').first()).toBeVisible();
    const href = await links.first().getAttribute('href');
    await links.first().click();
    await expect(page).toHaveURL(new RegExp(`${href}$`));
    await expect(page.locator(href)).toBeInViewport();
  }
});

test('the homepage and PDF share the introduction and AI verification example', async ({ page }) => {
  for (const route of ['./', 'print/']) {
    await page.goto(route);
    await expect(page.getByText('평소 사용하던 기술이 왜 필요한지', { exact: false })).toBeVisible();
    await expect(page.locator('.work-style')).toContainText('결제사 기록과 맞는지');
  }
});
