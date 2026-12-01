
import { test, expect, type Page } from '@playwright/test';

// =====================================================
// CẤU HÌNH KIỂM THỬ
// =====================================================

const source = 'Olho Clinico';
const MAX_DAYS = 7;
const MAX_PAGES = 2;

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

// =====================================================
// TRUY CẬP NGUỒN TIN OLHO CLINICO
// =====================================================

test.beforeEach(async ({ page }) => {
  await page.goto('http://olamoz.co.mz/');

  await page.getByRole('link', {
    name: source,
    exact: true
  }).click();

  await expect(
    page.locator(articleSelector).first(),
    'Không hiển thị danh sách bài viết'
  ).toBeVisible();
});

// =====================================================
// HÀM CHUYỂN SANG TRANG TIẾP THEO
// =====================================================

async function goToNextPage(
  page: Page,
  expectedPage: number
) {
  const nextButton = page.getByRole('link', {
    name: 'Próximo',
    exact: true
  });

  await expect(
    nextButton,
    'Không hiển thị nút Próximo'
  ).toBeVisible();

  await expect(
    nextButton,
    'Không thể thao tác nút Próximo'
  ).toBeEnabled();

  await nextButton.click();

  await expect(page).toHaveURL(
    new RegExp(`[?&]page-number=${expectedPage}(?:&|$)`)
  );

  await expect(
    page.locator(articleSelector).first(),
    `Trang ${expectedPage}: Không có bài viết`
  ).toBeVisible();

  console.log(`\nĐã chuyển sang trang ${expectedPage}`);
  console.log(`URL: ${page.url()}`);
}

// =====================================================
// HÀM KIỂM TRA GIAO DIỆN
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
// HÀM KIỂM TRA DỮ LIỆU BÀI VIẾT
// =====================================================

async function checkArticles(
  page: Page,
  pageNumber: number
) {
  console.log(
    `\n===== KIỂM TRA BÀI VIẾT TRANG ${pageNumber} =====`
  );

  const articles = page.locator(articleSelector);

  await expect(
    articles.first(),
    `Trang ${pageNumber}: Không có bài viết`
  ).toBeVisible();

  const total = await articles.count();

  console.log(`Nguồn tin: ${source}`);
  console.log(`Tổng số bài viết: ${total}`);

  expect.soft(
    total,
    `Trang ${pageNumber}: Danh sách bài viết rỗng`
  ).toBeGreaterThan(0);

  for (let i = 0; i < total; i++) {
    const data = await articles.nth(i).innerText();

    const lines = data
      .split('\n')
      .map(text => text.trim())
      .filter(Boolean);

    const title = lines[0] ?? '';

    const label = `Trang ${pageNumber} - Bài viết ${i + 1}`;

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

    // Kiểm tra dữ liệu không hợp lệ
    expect.soft(
      data,
      `${label}: Chứa dữ liệu không hợp lệ`
    ).not.toMatch(invalidData);

    // Kiểm tra đúng nguồn tin
    expect.soft(
      data,
      `${label}: Sai nguồn tin`
    ).toContain(source);

    // Kiểm tra có ngày giờ đăng bài
    expect.soft(
      data,
      `${label}: Thiếu ngày giờ đăng bài`
    ).toMatch(datePattern);
  }

  return total;
}

// =====================================================
// HÀM KIỂM TRA BÓNG ĐÁ, NHIỆT ĐỘ VÀ TỶ GIÁ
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
      pattern: /Futebol\s+\d{1,2}:\d{2}\s+\d{1,2}\/\d{1,2}/i
    },
    {
      name: 'Tempo',
      pattern: /Tempo\s+(?:-?\d+(?:[.,]\d+)?|null|undefined|NaN)\s*°/i
    },
    {
      name: 'Taxa de câmbio',
      pattern: /Taxa de câmbio[\s\S]*Compra/i
    }
  ];

  for (const widget of widgets) {
    const label = `Trang ${pageNumber} - ${widget.name}`;

    const section = page.locator('div')
      .filter({
        hasText: new RegExp(
          `^\\s*${widget.name}`,
          'i'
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

    expect.soft(
      data.replace(widget.name, '').trim(),
      `${label}: Dữ liệu rỗng`
    ).not.toBe('');

    expect.soft(
      data,
      `${label}: Dữ liệu không hợp lệ`
    ).not.toMatch(invalidData);

    // -------------------------------------------------
    // KIỂM TRA BÓNG ĐÁ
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
    // KIỂM TRA NHIỆT ĐỘ
    // -------------------------------------------------

    if (widget.name === 'Tempo') {
      expect.soft(
        data,
        `${label}: Nhiệt độ không hợp lệ`
      ).toMatch(/-?\d+(?:[.,]\d+)?\s*°/);
    }

    // -------------------------------------------------
    // KIỂM TRA TỶ GIÁ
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
          currencyName,
          `${label}: Mã tiền tệ không hợp lệ`
        ).toMatch(/^[A-Z]{3}$/);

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
// TC03 - KIỂM TRA GIAO DIỆN OLHO CLINICO
// =====================================================

test('TC03 - Kiểm tra giao diện Olho Clinico', async ({ page }) => {

  for (
    let pageNumber = 1;
    pageNumber <= MAX_PAGES;
    pageNumber++
  ) {
    if (pageNumber > 1) {
      await goToNextPage(page, pageNumber);
    }

    await checkInterface(page, pageNumber);
  }

  console.log('\n===== TỔNG KẾT GIAO DIỆN =====');
  console.log(`Nguồn tin: ${source}`);
  console.log(`Số trang đã kiểm tra: ${MAX_PAGES}`);
  console.log(`Tổng số lỗi: ${test.info().errors.length}`);
});

// =====================================================
// TC04 - KIỂM TRA DỮ LIỆU OLHO CLINICO
// =====================================================

test('TC04 - Kiểm tra dữ liệu Olho Clinico', async ({ page }) => {

  let totalArticles = 0;

  for (
    let pageNumber = 1;
    pageNumber <= MAX_PAGES;
    pageNumber++
  ) {
    if (pageNumber > 1) {
      await goToNextPage(page, pageNumber);
    }

    totalArticles += await checkArticles(
      page,
      pageNumber
    );

    await checkWidgets(page, pageNumber);
  }

  console.log('\n===== TỔNG KẾT DỮ LIỆU =====');
  console.log(`Nguồn tin: ${source}`);
  console.log(`Số trang đã kiểm tra: ${MAX_PAGES}`);
  console.log(`Tổng số bài viết: ${totalArticles}`);
  console.log(`Tổng số lỗi: ${test.info().errors.length}`);
});

// =====================================================
// TC05 - KIỂM TRA THỜI GIAN ĐĂNG BÀI OLHO CLINICO
// =====================================================

test('TC05 - Kiểm tra thời gian đăng bài Olho Clinico', async ({ page }) => {

  let totalArticles = 0;
  let validArticles = 0;
  let oldArticles = 0;
  let invalidDates = 0;

  const currentTime = Date.now();

  for (
    let pageNumber = 1;
    pageNumber <= MAX_PAGES;
    pageNumber++
  ) {
    if (pageNumber > 1) {
      await goToNextPage(page, pageNumber);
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

      // Lấy thời gian đăng bài
      const dateMatch = data.match(datePattern);

      expect.soft(
        dateMatch,
        `${label}: ${title} - Thiếu thời gian đăng`
      ).not.toBeNull();

      if (!dateMatch) {
        invalidDates++;
        pageInvalid++;

        console.error(
          'FAIL - Thiếu thời gian đăng'
        );

        continue;
      }

      const [
        ,
        day,
        month,
        year,
        hour,
        minute
      ] = dateMatch;

      // Kiểm tra ngày tháng có tồn tại hay không
      const calendarDate = new Date(
        Date.UTC(
          Number(year),
          Number(month) - 1,
          Number(day),
          Number(hour),
          Number(minute)
        )
      );

      const validCalendar =
        calendarDate.getUTCFullYear() === Number(year) &&
        calendarDate.getUTCMonth() + 1 === Number(month) &&
        calendarDate.getUTCDate() === Number(day) &&
        calendarDate.getUTCHours() === Number(hour) &&
        calendarDate.getUTCMinutes() === Number(minute);

      // Sử dụng múi giờ Mozambique UTC+2
      const publishedDate = new Date(
        `${year}-${month}-${day}T${hour}:${minute}:00+02:00`
      );

      // Tính số ngày kể từ thời điểm đăng bài
      const ageDays =
        (currentTime - publishedDate.getTime()) /
        (1000 * 60 * 60 * 24);

      console.log(`Ngày đăng: ${dateMatch[0]}`);

      const validDate =
        validCalendar &&
        Number.isFinite(ageDays) &&
        ageDays >= 0;

      expect.soft(
        validDate,
        `${label}: ${title} - Thời gian không hợp lệ`
      ).toBeTruthy();

      if (!validDate) {
        invalidDates++;
        pageInvalid++;

        console.error(
          'FAIL - Ngày giờ không hợp lệ'
        );

        continue;
      }

      console.log(
        `Đã đăng: ${ageDays.toFixed(2)} ngày`
      );

      // Kiểm tra bài viết không được quá 7 ngày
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

    // Tổng kết riêng từng trang
    console.log(
      `\n===== TỔNG KẾT TRANG ${pageNumber} =====`
    );

    console.log(`Tổng số bài viết: ${total}`);
    console.log(`Bài viết trong hạn: ${pageValid}`);

    console.log(
      `Bài viết quá ${MAX_DAYS} ngày: ${pageOld}`
    );

    console.log(
      `Bài viết lỗi thời gian: ${pageInvalid}`
    );
  }

  // Tổng kết cả hai trang
  console.log(
    '\n===== TỔNG KẾT THỜI GIAN ĐĂNG BÀI ====='
  );

  console.log(`Nguồn tin: ${source}`);
  console.log(`Số trang đã kiểm tra: ${MAX_PAGES}`);
  console.log(`Tổng số bài viết: ${totalArticles}`);
  console.log(`Bài viết trong hạn: ${validArticles}`);

  console.log(
    `Bài viết quá ${MAX_DAYS} ngày: ${oldArticles}`
  );

  console.log(
    `Bài viết lỗi thời gian: ${invalidDates}`
  );

  console.log(
    `Tổng số lỗi: ${test.info().errors.length}`
  );
});

// =====================================================
// TC06 - KIỂM TRA CHỨC NĂNG PHÂN TRANG OLHO CLINICO
// =====================================================

test('TC06 - Kiểm tra chức năng phân trang Olho Clinico', async ({ page }) => {

  const articles = page.locator(articleSelector);

  const nextButton = page.getByRole('link', {
    name: 'Próximo',
    exact: true
  });

  const previousButton = page.getByRole('link', {
    name: 'Anterior',
    exact: true
  });

  console.log(
    '\n===== KIỂM TRA CHỨC NĂNG PHÂN TRANG ====='
  );

  // -------------------------------------------------
  // 1. KIỂM TRA TRANG 1
  // -------------------------------------------------

  await expect(
    articles.first(),
    'Trang 1 không có bài viết'
  ).toBeVisible();

  const firstPageData =
    await articles.allInnerTexts();

  console.log('\n===== TRANG 1 =====');
  console.log(`URL trang 1: ${page.url()}`);

  console.log(
    `Số bài viết trang 1: ${firstPageData.length}`
  );

  // Trang 1 không được quay lại trang trước
  const previousAvailable =
    await previousButton.isVisible() &&
    await previousButton.isEnabled();

  expect.soft(
    previousAvailable,
    'Trang 1 không được phép quay lại trang trước'
  ).toBe(false);

  // -------------------------------------------------
  // 2. NHẤN NÚT PRÓXIMO
  // -------------------------------------------------

  await goToNextPage(page, 2);

  // Kiểm tra dữ liệu trang 2 khác trang 1
  await expect.poll(
    async () => {
      const currentData =
        await articles.allInnerTexts();

      return (
        currentData.length > 0 &&
        JSON.stringify(currentData) !==
        JSON.stringify(firstPageData)
      );
    },
    {
      message: 'Danh sách bài viết không thay đổi',
      timeout: 15000
    }
  ).toBe(true);

  const secondPageData =
    await articles.allInnerTexts();

  console.log('\n===== TRANG 2 =====');
  console.log(`URL trang 2: ${page.url()}`);

  console.log(
    `Số bài viết trang 2: ${secondPageData.length}`
  );

  // -------------------------------------------------
  // 3. KIỂM TRA BÀI VIẾT TRÙNG LẶP
  // -------------------------------------------------

  const normalize = (text: string) =>
    text.replace(/\s+/g, ' ').trim();

  const firstPageNormalized =
    firstPageData.map(normalize);

  const duplicates = secondPageData.filter(
    article =>
      firstPageNormalized.includes(
        normalize(article)
      )
  );

  console.log(
    `Số bài viết trùng lặp: ${duplicates.length}`
  );

  if (duplicates.length > 0) {
    console.error(
      'Danh sách bài viết trùng lặp:'
    );

    console.error(duplicates);
  }

  expect.soft(
    duplicates,
    'Phát hiện bài viết trùng giữa trang 1 và trang 2'
  ).toHaveLength(0);

  // -------------------------------------------------
  // 4. KIỂM TRA HAI NÚT TẠI TRANG 2
  // -------------------------------------------------

  await expect.soft(
    nextButton,
    'Trang 2: Không hiển thị nút Próximo'
  ).toBeVisible();

  await expect.soft(
    nextButton,
    'Trang 2: Không thể thao tác nút Próximo'
  ).toBeEnabled();

  await expect(
    previousButton,
    'Trang 2: Không hiển thị nút Anterior'
  ).toBeVisible();

  await expect(
    previousButton,
    'Trang 2: Không thể thao tác nút Anterior'
  ).toBeEnabled();

  // -------------------------------------------------
  // 5. NHẤN ANTERIOR QUAY LẠI TRANG 1
  // -------------------------------------------------

  await previousButton.click();

  await expect(page).toHaveURL(
    /[?&]page-number=1(?:&|$)/
  );

  console.log('\nĐã nhấn nút Anterior');

  console.log(
    `URL sau khi quay lại: ${page.url()}`
  );

  // Kiểm tra dữ liệu khớp với trang ban đầu
  await expect.poll(
    async () => {
      const currentData =
        await articles.allInnerTexts();

      return currentData.map(normalize);
    },
    {
      message: 'Dữ liệu không khớp với trang ban đầu',
      timeout: 15000
    }
  ).toEqual(firstPageNormalized);

  console.log(
    'Đã quay lại đúng danh sách bài viết ban đầu'
  );

  // Kiểm tra trạng thái nút sau khi quay lại
  await expect.soft(
    nextButton,
    'Không hiển thị nút Próximo sau khi quay lại'
  ).toBeVisible();

  await expect.soft(
    nextButton,
    'Không thể thao tác nút Próximo sau khi quay lại'
  ).toBeEnabled();

  const previousAvailableAfterReturn =
    await previousButton.isVisible() &&
    await previousButton.isEnabled();

  expect.soft(
    previousAvailableAfterReturn,
    'Trang 1 vẫn cho phép quay lại trang trước'
  ).toBe(false);

  // -------------------------------------------------
  // 6. TỔNG KẾT PHÂN TRANG
  // -------------------------------------------------

  console.log('\n===== TỔNG KẾT PHÂN TRANG =====');
  console.log(`Nguồn tin: ${source}`);

  console.log(
    `Số bài viết trang 1: ${firstPageData.length}`
  );

  console.log(
    `Số bài viết trang 2: ${secondPageData.length}`
  );

  console.log(
    `Số bài viết trùng lặp: ${duplicates.length}`
  );

  console.log(
    `Tổng số lỗi: ${test.info().errors.length}`
  );
});
