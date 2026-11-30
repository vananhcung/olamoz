
import { test, expect, type Page } from '@playwright/test';

// =====================================================
// 1. CẤU HÌNH CHUNG
// =====================================================

const source = 'Jornal Noticias';
const MAX_DAYS = 7;

const articleSelector =
  '.row.highlight article:visible, .row.post-list article:visible';

const sections = [
  'Listas de Origens',
  source,
  'Futebol',
  'Tempo',
  'Taxa de câmbio'
];

const invalidData = /\b(null|undefined|NaN)\b/i;

const datePattern =
  /(\d{2})\/(\d{2})\/(\d{4})\s+(\d{2}):(\d{2})/;

test.setTimeout(120000);

// Mở nguồn tin trước mỗi test case
test.beforeEach(async ({ page }) => {

  await page.goto('http://olamoz.co.mz/');

  await page.getByRole('link', {
    name: source,
    exact: true
  }).click();

  await expect(
    page.locator(articleSelector).first()
  ).toBeVisible();

});

// =====================================================
// 2. HÀM CHUYỂN SANG TRANG TIẾP THEO
// =====================================================

async function goToNextPage(
  page: Page,
  expectedPage: number
) {

  const nextButton = page.getByRole('link', {
    name: 'Próximo',
    exact: true
  });

  await expect(nextButton).toBeVisible();
  await expect(nextButton).toBeEnabled();

  await nextButton.click();

  await expect(page).toHaveURL(
    new RegExp(`[?&]page-number=${expectedPage}(?:&|$)`)
  );

  await expect(
    page.locator(articleSelector).first()
  ).toBeVisible();

  console.log(`Đã chuyển sang trang ${expectedPage}`);
  console.log(`URL: ${page.url()}`);

}

// =====================================================
// 3. HÀM KIỂM TRA GIAO DIỆN
// =====================================================

async function checkInterface(
  page: Page,
  pageNumber: number
) {

  console.log(
    `\n===== KIỂM TRA GIAO DIỆN TRANG ${pageNumber} =====`
  );

  for (const name of sections) {

    await expect.soft(
      page.getByText(name, { exact: true }).first(),
      `Trang ${pageNumber}: Không hiển thị ${name}`
    ).toBeVisible();

  }

  await expect.soft(
    page.locator(articleSelector).first(),
    `Trang ${pageNumber}: Không có danh sách bài viết`
  ).toBeVisible();

  await expect.soft(
    page.getByRole('link', {
      name: 'Próximo',
      exact: true
    }),
    `Trang ${pageNumber}: Không hiển thị nút Próximo`
  ).toBeVisible();

  if (pageNumber > 1) {

    await expect.soft(
      page.getByRole('link', {
        name: 'Anterior',
        exact: true
      }),
      `Trang ${pageNumber}: Không hiển thị nút Anterior`
    ).toBeVisible();

  }

}

// =====================================================
// 4. HÀM KIỂM TRA DỮ LIỆU BÀI VIẾT
// =====================================================

async function checkArticles(
  page: Page,
  pageNumber: number
) {

  console.log(
    `\n===== KIỂM TRA BÀI VIẾT TRANG ${pageNumber} =====`
  );

  const articles = page.locator(articleSelector);

  await expect(articles.first()).toBeVisible();

  const total = await articles.count();

  console.log(`Nguồn tin: ${source}`);
  console.log(`Tổng số bài viết: ${total}`);

  expect.soft(
    total,
    `Trang ${pageNumber}: Danh sách bài viết rỗng`
  ).toBeGreaterThan(0);

  for (let i = 0; i < total; i++) {

    const article = articles.nth(i);
    const data = await article.innerText();

    const lines = data
      .split('\n')
      .map(text => text.trim())
      .filter(Boolean);

    const title = lines[0] ?? '';

    const label =
      `Trang ${pageNumber} - Bài viết ${i + 1}`;

    console.log(`\n========== ${label} ==========`);
    console.log(data);

    // Kiểm tra dữ liệu không rỗng
    expect.soft(
      data.trim(),
      `${label}: Dữ liệu rỗng`
    ).not.toBe('');

    // Kiểm tra tiêu đề
    expect.soft(
      title,
      `${label}: Thiếu tiêu đề`
    ).not.toBe('');

    // Kiểm tra chuyên mục
    const category = lines.find(
      (line, index) =>
        index > 0 &&
        !line.includes(source) &&
        !datePattern.test(line)
    ) ?? '';

    expect.soft(
      category,
      `${label}: Thiếu chuyên mục`
    ).not.toBe('');

    // Kiểm tra dữ liệu bất thường
    expect.soft(
      data,
      `${label}: Chứa dữ liệu không hợp lệ`
    ).not.toMatch(invalidData);

    // Kiểm tra tên nguồn tin
    expect.soft(
      data,
      `${label}: Sai nguồn tin`
    ).toContain(source);

    // Kiểm tra ngày giờ đăng
    expect.soft(
      data,
      `${label}: Thiếu ngày giờ đăng bài`
    ).toMatch(datePattern);

  }

}

// =====================================================
// 5. HÀM KIỂM TRA DỮ LIỆU TIỆN ÍCH
// =====================================================

async function checkWidgets(
  page: Page,
  pageNumber: number
) {

  console.log(
    `\n===== KIỂM TRA TIỆN ÍCH TRANG ${pageNumber} =====`
  );

  const widgets = [
    {
      name: 'Futebol',
      pattern:
        /Futebol\s+\d{1,2}:\d{2}\s+\d{1,2}\/\d{1,2}/i
    },
    {
      name: 'Tempo',
      pattern:
        /Tempo\s+(?:-?\d+(?:[.,]\d+)?|null|undefined|NaN)\s*°/i
    },
    {
      name: 'Taxa de câmbio',
      pattern:
        /Taxa de câmbio[\s\S]*Compra/i
    }
  ];

  for (const widget of widgets) {

    const label =
      `Trang ${pageNumber} - ${widget.name}`;

    const section = page.locator('div')
      .filter({
        hasText: new RegExp(
          `^\\s*${widget.name}`, 'i'
        )
      })
      .filter({
        hasText: widget.pattern
      })
      .last();

    await expect.soft(
      section,
      `${label}: Không hiển thị dữ liệu`
    ).toBeVisible({ timeout: 10000 });

    if (!(await section.isVisible())) {

      console.error(
        `FAIL - ${label}: Không tìm thấy dữ liệu`
      );

      continue;

    }

    const data = await section.innerText();

    console.log(`\n${label}:`);
    console.log(data);

    // Kiểm tra dữ liệu không rỗng
    expect.soft(
      data.replace(widget.name, '').trim(),
      `${label}: Dữ liệu rỗng`
    ).not.toBe('');

    // Kiểm tra null, undefined, NaN
    expect.soft(
      data,
      `${label}: Dữ liệu không hợp lệ`
    ).not.toMatch(invalidData);

    // -------------------------------------------------
    // KIỂM TRA FUTEBOL
    // -------------------------------------------------

    if (widget.name === 'Futebol') {

      expect.soft(
        data,
        `${label}: Thiếu giờ thi đấu`
      ).toMatch(/\d{1,2}:\d{2}/);

      expect.soft(
        data,
        `${label}: Thiếu ngày thi đấu`
      ).toMatch(/\d{1,2}\/\d{1,2}/);

      expect.soft(
        data,
        `${label}: Thiếu thông tin đối đầu`
      ).toMatch(/\bVS\b/i);

      expect.soft(
        data,
        `${label}: Thiếu tỷ số`
      ).toMatch(/\d+\s*-\s*\d+/);

    }

    // -------------------------------------------------
    // KIỂM TRA TEMPO
    // -------------------------------------------------

    if (widget.name === 'Tempo') {

      expect.soft(
        data,
        `${label}: Nhiệt độ không hợp lệ`
      ).toMatch(/-?\d+(?:[.,]\d+)?\s*°/);

    }

    // -------------------------------------------------
    // KIỂM TRA TAXA DE CÂMBIO
    // -------------------------------------------------

    if (widget.name === 'Taxa de câmbio') {

      const currencies = data
        .replace(widget.name, '')
        .trim()
        .split(/(?=\b[A-Z]{3}\b)/)
        .map(item => item.trim())
        .filter(Boolean);

      console.log(
        `Tổng số loại tiền tệ: ${currencies.length}`
      );

      expect.soft(
        currencies.length,
        `${label}: Không có dữ liệu tiền tệ`
      ).toBeGreaterThan(0);

      for (const currency of currencies) {

        const currencyName =
          currency.match(/^[A-Z]{3}\b/)?.[0]
          ?? 'Không xác định';

        expect.soft(
          currency,
          `${label} - ${currencyName}: Thiếu tỷ giá mua`
        ).toMatch(/Compra\s+\d+(?:[.,]\d+)?/i);

        expect.soft(
          currency,
          `${label} - ${currencyName}: Thiếu tỷ giá bán`
        ).toMatch(/Venda\s+\d+(?:[.,]\d+)?/i);

      }

    }

  }

}

// =====================================================
// TC07 - KIỂM TRA GIAO DIỆN TRANG 1 VÀ TRANG 2
// =====================================================

test('TC07 - Kiểm tra giao diện Jornal Noticias', async ({ page }) => {

  // Kiểm tra giao diện trang 1
  await checkInterface(page, 1);

  // Chuyển sang trang 2
  await goToNextPage(page, 2);

  // Kiểm tra giao diện trang 2
  await checkInterface(page, 2);

  console.log('\n===== TỔNG KẾT GIAO DIỆN =====');
  console.log('Số trang đã kiểm tra: 2');
  console.log(`Tổng số lỗi: ${test.info().errors.length}`);

});

// =====================================================
// TC08 - KIỂM TRA DỮ LIỆU TRANG 1 VÀ TRANG 2
// =====================================================

test('TC08 - Kiểm tra dữ liệu Jornal Noticias', async ({ page }) => {

  // Kiểm tra dữ liệu trang 1
  await checkArticles(page, 1);
  await checkWidgets(page, 1);

  // Chuyển sang trang 2
  await goToNextPage(page, 2);

  // Kiểm tra dữ liệu trang 2
  await checkArticles(page, 2);
  await checkWidgets(page, 2);

  console.log('\n===== TỔNG KẾT DỮ LIỆU =====');
  console.log('Số trang đã kiểm tra: 2');
  console.log(`Tổng số lỗi: ${test.info().errors.length}`);

});

// =====================================================
// TC09 - KIỂM TRA THỜI GIAN ĐĂNG BÀI TRANG 1 VÀ TRANG 2
// =====================================================

test('TC09 - Kiểm tra thời gian đăng bài Jornal Noticias', async ({ page }) => {

  test.setTimeout(120000);

  let totalArticles = 0;
  let validArticles = 0;
  let oldArticles = 0;
  let invalidDates = 0;

  // Kiểm tra lần lượt trang 1 và trang 2
  for (let pageNumber = 1; pageNumber <= 2; pageNumber++) {

    // Chuyển sang trang 2
    if (pageNumber === 2) {
      await goToNextPage(page, 2);
    }

    console.log(
      `\n===== KIỂM TRA THỜI GIAN ĐĂNG BÀI TRANG ${pageNumber} =====`
    );

    const articles = page.locator(articleSelector);

    await expect(
      articles.first(),
      `Trang ${pageNumber}: Không có bài viết`
    ).toBeVisible();

    const total = await articles.count();

    totalArticles += total;

    let pageValid = 0;
    let pageOld = 0;
    let pageInvalid = 0;

    console.log(`Nguồn tin: ${source}`);
    console.log(`Trang: ${pageNumber}`);
    console.log(`Tổng số bài viết: ${total}`);

    // Kiểm tra từng bài viết
    for (let i = 0; i < total; i++) {

      const data = await articles.nth(i).innerText();

      const title = data
        .split('\n')
        .map(text => text.trim())
        .find(Boolean) ?? '';

      const label =
        `Trang ${pageNumber} - Bài viết ${i + 1}`;

      console.log(`\n========== ${label} ==========`);
      console.log(`Tiêu đề: ${title}`);

      // Lấy ngày giờ đăng bài
      const dateMatch = data.match(datePattern);

      expect.soft(
        dateMatch,
        `${label}: ${title} - Thiếu thời gian đăng`
      ).not.toBeNull();

      if (!dateMatch) {

        invalidDates++;
        pageInvalid++;

        console.error('FAIL - Thiếu thời gian đăng');

        continue;

      }

      const [, day, month, year, hour, minute] =
        dateMatch;

      // Thời gian Mozambique UTC+2
      const publishedDate = new Date(
        `${year}-${month}-${day}T${hour}:${minute}:00+02:00`
      );

      // Tính số ngày kể từ khi đăng bài
      const ageDays =
        (Date.now() - publishedDate.getTime()) /
        (1000 * 60 * 60 * 24);

      console.log(`Ngày đăng: ${dateMatch[0]}`);

      // Kiểm tra ngày giờ hợp lệ
      const validDate =
        Number.isFinite(ageDays) && ageDays >= 0;

      expect.soft(
        validDate,
        `${label}: ${title} - Thời gian không hợp lệ`
      ).toBeTruthy();

      if (!validDate) {

        invalidDates++;
        pageInvalid++;

        console.error('FAIL - Ngày giờ không hợp lệ');

        continue;

      }

      console.log(`Đã đăng: ${ageDays.toFixed(2)} ngày`);

      // Kiểm tra bài viết không quá 7 ngày
      expect.soft(
        ageDays,
        `${label}: ${title} - Đã đăng ${ageDays.toFixed(2)} ngày`
      ).toBeLessThanOrEqual(MAX_DAYS);

      if (ageDays > MAX_DAYS) {

        oldArticles++;
        pageOld++;

        console.error(
          `FAIL - Bài viết đã quá ${MAX_DAYS} ngày`
        );

      } else {

        validArticles++;
        pageValid++;

        console.log(
          'PASS - Thời gian đăng hợp lệ'
        );

      }

    }

    // Tổng kết kết quả từng trang
    console.log(`\n===== TỔNG KẾT TRANG ${pageNumber} =====`);
    console.log(`Tổng số bài viết: ${total}`);
    console.log(`Bài viết trong hạn: ${pageValid}`);
    console.log(`Bài viết quá ${MAX_DAYS} ngày: ${pageOld}`);
    console.log(`Bài viết lỗi thời gian: ${pageInvalid}`);

  }

  // Tổng kết kết quả cả hai trang
  console.log('\n===== TỔNG KẾT THỜI GIAN ĐĂNG BÀI =====');
  console.log(`Nguồn tin: ${source}`);
  console.log('Số trang đã kiểm tra: 2');
  console.log(`Tổng số bài viết: ${totalArticles}`);
  console.log(`Bài viết trong hạn: ${validArticles}`);
  console.log(`Bài viết quá ${MAX_DAYS} ngày: ${oldArticles}`);
  console.log(`Bài viết lỗi thời gian: ${invalidDates}`);
  console.log(`Tổng số lỗi: ${test.info().errors.length}`);

});

// =====================================================
// TC10 - KIỂM TRA CHỨC NĂNG PHÂN TRANG
// =====================================================

test('TC10 - Kiểm tra chức năng phân trang Jornal Noticias', async ({ page }) => {

  const articles = page.locator(articleSelector);

  console.log('\n===== KIỂM TRA CHỨC NĂNG PHÂN TRANG =====');

  // ---------------------------------------------------
  // 1. LƯU DỮ LIỆU TRANG 1
  // ---------------------------------------------------

  await expect(articles.first()).toBeVisible();

  const firstPageData = await articles.allInnerTexts();

  console.log(`URL trang 1: ${page.url()}`);
  console.log(`Số bài viết trang 1: ${firstPageData.length}`);

  // ---------------------------------------------------
  // 2. CHUYỂN SANG TRANG 2
  // ---------------------------------------------------

  await goToNextPage(page, 2);

  await expect.poll(
    async () => {

      const currentData = await articles.allInnerTexts();

      return currentData.length > 0 &&
        JSON.stringify(currentData) !==
        JSON.stringify(firstPageData);

    },
    {
      message: 'Danh sách bài viết không thay đổi',
      timeout: 15000
    }
  ).toBe(true);

  const secondPageData = await articles.allInnerTexts();

  console.log(`Số bài viết trang 2: ${secondPageData.length}`);

  // ---------------------------------------------------
  // 3. KIỂM TRA BÀI VIẾT TRÙNG LẶP
  // ---------------------------------------------------

  const duplicates = secondPageData.filter(
    article => firstPageData.includes(article)
  );

  console.log(`Số bài viết trùng lặp: ${duplicates.length}`);

  expect.soft(
    duplicates,
    'Phát hiện bài viết trùng giữa trang 1 và trang 2'
  ).toHaveLength(0);

  // ---------------------------------------------------
  // 4. KIỂM TRA HAI NÚT TẠI TRANG 2
  // ---------------------------------------------------

  const nextButton = page.getByRole('link', {
    name: 'Próximo',
    exact: true
  });

  const previousButton = page.getByRole('link', {
    name: 'Anterior',
    exact: true
  });

  await expect.soft(
    nextButton,
    'Trang 2: Không hiển thị nút Próximo'
  ).toBeVisible();

  await expect.soft(
    nextButton,
    'Trang 2: Không thể thao tác Próximo'
  ).toBeEnabled();

  await expect(
    previousButton,
    'Trang 2: Không hiển thị nút Anterior'
  ).toBeVisible();

  await expect(
    previousButton,
    'Trang 2: Không thể thao tác Anterior'
  ).toBeEnabled();

  // ---------------------------------------------------
  // 5. NHẤN ANTERIOR QUAY LẠI TRANG 1
  // ---------------------------------------------------

  await previousButton.click();

  await expect(page).toHaveURL(
    /[?&]page-number=1(?:&|$)/
  );

  console.log('\nĐã nhấn nút Anterior');
  console.log(`URL sau khi quay lại: ${page.url()}`);

  // ---------------------------------------------------
  // 6. KIỂM TRA DỮ LIỆU SAU KHI QUAY LẠI
  // ---------------------------------------------------

  await expect.poll(
    async () => await articles.allInnerTexts(),
    {
      message: 'Dữ liệu không khớp với trang ban đầu',
      timeout: 15000
    }
  ).toEqual(firstPageData);

  console.log('Đã quay lại đúng danh sách bài viết ban đầu');

  console.log('\n===== TỔNG KẾT PHÂN TRANG =====');
  console.log(`Số bài viết trang 1: ${firstPageData.length}`);
  console.log(`Số bài viết trang 2: ${secondPageData.length}`);
  console.log(`Số bài viết trùng lặp: ${duplicates.length}`);
  console.log(`Tổng số lỗi: ${test.info().errors.length}`);

});
