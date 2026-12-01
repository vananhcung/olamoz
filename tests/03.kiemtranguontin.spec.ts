
import {
  test,
  expect,
  type Page,
  type Locator
} from '@playwright/test';

import {
  sources,
  type SourceConfig
} from '../data/sources';

// =====================================================
// 1. CẤU HÌNH CHUNG
// =====================================================

const BASE_URL = 'http://olamoz.co.mz/';

const articleSelector =
  '.row.highlight article:visible, .row.post-list article:visible';

const invalidData =
  /\b(null|undefined|NaN)\b/i;

const datePattern =
  /(\d{2})\/(\d{2})\/(\d{4})\s+(\d{2}):(\d{2})/;

const DAY_MS = 24 * 60 * 60 * 1000;

test.setTimeout(120000);

// =====================================================
// 2. HÀM HỖ TRỢ
// =====================================================

function getTestId(id: number) {
  return `TC${String(id).padStart(2, '0')}`;
}

function normalize(text: string) {
  return text.replace(/\s+/g, ' ').trim();
}

function printHeader(title: string) {
  console.log('\n========================================');
  console.log(title);
  console.log('========================================');
}

function printSummary(source: string) {
  console.log('\n===== TỔNG KẾT =====');
  console.log(`Nguồn tin: ${source}`);
  console.log(`Tổng số lỗi: ${test.info().errors.length}`);

  console.log(
    test.info().errors.length === 0
      ? 'KẾT QUẢ: PASS'
      : 'KẾT QUẢ: FAIL'
  );
}

function isValidUrl(value: string) {

  try {

    const url = new URL(value, BASE_URL);

    return (
      ['http:', 'https:'].includes(url.protocol) &&
      value.trim() !== '' &&
      !value.startsWith('#')
    );

  } catch {

    return false;

  }
}

// =====================================================
// 3. GHI NHẬN LỖI WEBSITE
// =====================================================

function monitorWebsite(page: Page) {

  page.on('pageerror', error => {

    console.warn(
      `[JAVASCRIPT ERROR] ${error.message}`
    );

  });

  page.on('requestfailed', request => {

    console.warn(
      `[REQUEST FAILED] ${request.method()} ${request.url()}`
    );

    console.warn(
      request.failure()?.errorText
    );

  });

  page.on('response', response => {

    const status = response.status();

    const resourceType =
      response.request().resourceType();

    if (
      ['xhr', 'fetch'].includes(resourceType) &&
      status >= 400
    ) {

      console.warn(
        `[API ERROR] ${status} - ${response.url()}`
      );

    }

  });

}

// =====================================================
// 4. KIỂM TRA TRUY CẬP WEBSITE
// =====================================================

async function openSource(
  page: Page,
  config: SourceConfig
) {

  monitorWebsite(page);

  printHeader(
    `TRUY CẬP NGUỒN TIN: ${config.name}`
  );

  const homeResponse = await page.goto(
    BASE_URL,
    {
      waitUntil: 'domcontentloaded',
      timeout: 30000
    }
  );

  expect(
    homeResponse,
    'Không nhận được phản hồi từ Home'
  ).not.toBeNull();

  expect(
    homeResponse?.status() ?? 0,
    'Home trả về HTTP status không hợp lệ'
  ).toBeLessThan(400);

  const sourceLinks = page.getByRole('link', {
    name: config.name,
    exact: true
  });

  const nextSlide = page.getByRole('button', {
    name: 'Next slide',
    exact: true
  }).first();

  // Tìm nguồn tin trong danh sách slide

  for (let i = 0; i < 20; i++) {

    const count = await sourceLinks.count();

    for (let j = 0; j < count; j++) {

      const link = sourceLinks.nth(j);

      if (!(await link.isVisible())) {
        continue;
      }

      try {

        await link.click({
          trial: true,
          timeout: 1500
        });

      } catch {

        continue;

      }

      // Ghi nhận phản hồi khi mở nguồn tin

      const responsePromise = page.waitForResponse(
        response =>
          response.request().isNavigationRequest() &&
          response.url().includes('/source/'),
        { timeout: 15000 }
      ).catch(() => null);

      await link.click();

      const response = await responsePromise;

      if (response) {

        expect(
          response.status(),
          `${config.name}: HTTP status lỗi`
        ).toBeLessThan(400);

        console.log(
          `HTTP status: ${response.status()}`
        );

      }

      expect(
        page.url(),
        `${config.name}: Lỗi tải trang`
      ).not.toContain('chrome-error://');

      await expect(
        page,
        `${config.name}: Sai URL nguồn tin`
      ).toHaveURL(/\/source\//);

      await expect(
        page.locator(articleSelector).first(),
        `${config.name}: Không có bài viết`
      ).toBeVisible();

      console.log(`PASS - Truy cập ${config.name}`);
      console.log(`URL: ${page.url()}`);

      return;

    }

    if (
      !(await nextSlide.isVisible()) ||
      !(await nextSlide.isEnabled())
    ) {

      break;

    }

    await nextSlide.click();

    console.log(
      `Đang tìm ${config.name} - Slide ${i + 2}`
    );

  }

  throw new Error(
    `Không tìm thấy nguồn tin: ${config.name}`
  );

}

// =====================================================
// 5. HÀM LẤY NÚT PHÂN TRANG
// =====================================================

function getNextButton(page: Page) {

  return page.getByRole('link', {
    name: 'Próximo',
    exact: true
  });

}

function getPreviousButton(page: Page) {

  return page.getByRole('link', {
    name: 'Anterior',
    exact: true
  });

}

async function isButtonAvailable(
  button: Locator
) {

  return (
    await button.isVisible() &&
    await button.isEnabled()
  );

}

// =====================================================
// 6. CHUYỂN SANG TRANG TIẾP THEO
// =====================================================

async function goToNextPage(
  page: Page,
  expectedPage: number
) {

  const nextButton = getNextButton(page);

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
    new RegExp(
      `[?&]page-number=${expectedPage}(?:&|$)`
    )
  );

  await expect(
    page.locator(articleSelector).first(),
    `Trang ${expectedPage}: Không có bài viết`
  ).toBeVisible();

  console.log(
    `PASS - Đã chuyển sang trang ${expectedPage}`
  );

  console.log(`URL: ${page.url()}`);

}

// =====================================================
// 7. KIỂM TRA GIAO DIỆN
// =====================================================

async function checkInterface(
  page: Page,
  config: SourceConfig,
  pageNumber: number
) {

  printHeader(
    `${config.name} - GIAO DIỆN TRANG ${pageNumber}`
  );

  const sections = [
    'Listas de Origens',
    config.name
  ];

  if (config.checkWidgets) {

    sections.push(
      'Futebol',
      'Tempo',
      'Taxa de câmbio'
    );

  }

  for (const name of sections) {

    const section = page.getByText(name, {
      exact: true
    }).first();

    await expect.soft(
      section,
      `Trang ${pageNumber}: Thiếu ${name}`
    ).toBeVisible({
      timeout: 5000
    });

    console.log(
      `${await section.isVisible() ? 'PASS' : 'FAIL'} - ${name}`
    );

  }

  await expect.soft(
    page.locator(articleSelector).first(),
    'Không hiển thị danh sách bài viết'
  ).toBeVisible();

  const nextButton = getNextButton(page);
  const previousButton = getPreviousButton(page);

  const shouldHaveNext =
    pageNumber < config.maxPages ||
    (
      pageNumber === 2 &&
      config.expectNextOnPage2
    );

  if (shouldHaveNext) {

    await expect.soft(
      nextButton,
      `Trang ${pageNumber}: Thiếu nút Próximo`
    ).toBeVisible();

  }

  if (pageNumber === 1) {

    expect.soft(
      await isButtonAvailable(previousButton),
      'Trang 1 không được quay lại trang trước'
    ).toBe(false);

  } else {

    await expect.soft(
      previousButton,
      `Trang ${pageNumber}: Thiếu nút Anterior`
    ).toBeVisible();

  }

}

// =====================================================
// 8. LẤY TIÊU ĐỀ VÀ URL BÀI VIẾT
// =====================================================

async function getArticleInfo(
  article: Locator
) {

  const data = await article.innerText();

  const lines = data
    .split('\n')
    .map(text => text.trim())
    .filter(Boolean);

  const heading = article.locator(
    'h1, h2, h3, h4, h5, h6'
  ).first();

  const title =
    await heading.count() > 0
      ? normalize(await heading.innerText())
      : lines[0] ?? '';

  const links = await article
    .locator('a[href]')
    .evaluateAll(elements =>
      elements.map(element => ({
        text: (element.textContent ?? '').trim(),
        href: element.getAttribute('href') ?? ''
      }))
    );

  // Ưu tiên link có nội dung trùng tiêu đề

  const titleLink = links.find(
    link =>
      normalize(link.text) === normalize(title) &&
      isValidUrl(link.href)
  );

  const href = titleLink?.href ?? '';

  return {
    data,
    lines,
    title,
    href
  };

}

// =====================================================
// 9. TẠO ĐỊNH DANH BÀI VIẾT
// =====================================================

function getArticleKey(
  href: string,
  title: string,
  currentUrl: string
) {

  if (href && isValidUrl(href)) {

    const url = new URL(href, currentUrl);

    // Bỏ phần fragment
    url.hash = '';

    return url.href;

  }

  // Dùng tiêu đề khi chưa xác định được URL
  return normalize(title).toLowerCase();

}

async function getArticleKeys(page: Page) {

  const articles = page.locator(articleSelector);

  const total = await articles.count();

  const keys: string[] = [];

  for (let i = 0; i < total; i++) {

    const info = await getArticleInfo(
      articles.nth(i)
    );

    keys.push(
      getArticleKey(
        info.href,
        info.title,
        page.url()
      )
    );

  }

  return keys;

}

// =====================================================
// 10. KIỂM TRA ẢNH BÀI VIẾT
// =====================================================

async function checkArticleImages(
  article: Locator,
  label: string
) {

  const images = article.locator('img');

  const total = await images.count();

  expect.soft(
    total,
    `${label}: Không có ảnh bài viết`
  ).toBeGreaterThan(0);

  for (let i = 0; i < total; i++) {

    const image = images.nth(i);

    // Bỏ qua ảnh phụ bị ẩn

    if (!(await image.isVisible())) {
      continue;
    }

    await image.scrollIntoViewIfNeeded();

    await expect.soft.poll(
      async () => {

        return image.evaluate(element => {

          const img = element as HTMLImageElement;

          return (
            img.complete &&
            img.naturalWidth > 0 &&
            img.naturalHeight > 0
          );

        });

      },
      {
        message:
          `${label}: Ảnh ${i + 1} không tải được`,
        timeout: 5000
      }
    ).toBe(true);

    const src =
      await image.getAttribute('src');

    console.log(
      `Ảnh ${i + 1}: ${src ?? 'Không có src'}`
    );

  }

}

// =====================================================
// 11. KIỂM TRA DỮ LIỆU TỪNG BÀI VIẾT
// =====================================================

async function checkArticles(
  page: Page,
  config: SourceConfig,
  pageNumber: number
) {

  printHeader(
    `${config.name} - DỮ LIỆU TRANG ${pageNumber}`
  );

  const articles = page.locator(articleSelector);

  await expect(
    articles.first(),
    'Không tìm thấy bài viết'
  ).toBeVisible();

  const total = await articles.count();

  const articleKeys: string[] = [];

  console.log(`Tổng số bài viết: ${total}`);

  expect.soft(
    total,
    'Danh sách bài viết rỗng'
  ).toBeGreaterThan(0);

  for (let i = 0; i < total; i++) {

    const article = articles.nth(i);

    const info = await getArticleInfo(article);

    const label =
      `${config.name} - Trang ${pageNumber} - Bài ${i + 1}`;

    console.log(`\n========== ${label} ==========`);
    console.log(info.data);

    // Kiểm tra dữ liệu và tiêu đề

    expect.soft(
      info.data.trim(),
      `${label}: Dữ liệu rỗng`
    ).not.toBe('');

    expect.soft(
      info.title,
      `${label}: Thiếu tiêu đề`
    ).not.toBe('');

    expect.soft(
      info.data,
      `${label}: Chứa null, undefined hoặc NaN`
    ).not.toMatch(invalidData);

    // Kiểm tra chuyên mục

    if (config.checkCategory) {

      const category = info.lines.find(
        line =>
          normalize(line) !== normalize(info.title) &&
          !line.includes(config.name) &&
          !datePattern.test(line)
      ) ?? '';

      expect.soft(
        category,
        `${label}: Thiếu chuyên mục`
      ).not.toBe('');

      console.log(`Chuyên mục: ${category}`);

    }

    // Kiểm tra nguồn tin

    if (config.checkSourceName) {

      expect.soft(
        info.data,
        `${label}: Sai hoặc thiếu nguồn tin`
      ).toContain(config.name);

    }

    // Kiểm tra đường dẫn bài viết

    if (config.checkArticleLink) {

      expect.soft(
        isValidUrl(info.href),
        `${label}: URL tiêu đề bài viết không hợp lệ`
      ).toBe(true);

      console.log(
        `URL bài viết: ${info.href || 'Không tìm thấy'}`
      );

    }

    // Kiểm tra ảnh

    if (config.checkImage) {

      await checkArticleImages(
        article,
        label
      );

    }

    // Lưu định danh bài viết

    articleKeys.push(
      getArticleKey(
        info.href,
        info.title,
        page.url()
      )
    );

  }

  // Kiểm tra trùng bài trong cùng trang

  const duplicates = articleKeys.filter(
    (key, index) =>
      articleKeys.indexOf(key) !== index
  );

  console.log(
    `Số bài viết trùng trong trang: ${duplicates.length}`
  );

  expect.soft(
    duplicates,
    `Trang ${pageNumber}: Có bài viết trùng lặp`
  ).toHaveLength(0);

  return total;

}

// =====================================================
// 12. KIỂM TRA DỮ LIỆU TIỆN ÍCH
// =====================================================

async function checkWidgets(
  page: Page,
  config: SourceConfig,
  pageNumber: number
) {

  if (!config.checkWidgets) {

    console.log(
      'Không áp dụng kiểm tra tiện ích theo cấu hình'
    );

    return;

  }

  printHeader(
    `${config.name} - TIỆN ÍCH TRANG ${pageNumber}`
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
      `${config.name} - Trang ${pageNumber} - ${widget.name}`;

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
    ).toBeVisible({
      timeout: 5000
    });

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

    // =================================================
    // KIỂM TRA BÓNG ĐÁ
    // =================================================

    if (widget.name === 'Futebol') {

      const footballData = data
        .replace('Futebol', '')
        .trim();

      const matches = footballData
        .split(
          /(?=\d{1,2}:\d{2}\s+\d{1,2}\/\d{1,2})/
        )
        .map(item => item.trim())
        .filter(Boolean);

      expect.soft(
        matches.length,
        `${label}: Không có trận đấu`
      ).toBeGreaterThan(0);

      console.log(
        `Tổng số trận đấu: ${matches.length}`
      );

      for (let i = 0; i < matches.length; i++) {

        const match = matches[i];

        const matchLabel =
          `${label} - Trận ${i + 1}`;

        console.log(`\n${matchLabel}:`);
        console.log(match);

        expect.soft(
          match,
          `${matchLabel}: Thiếu giờ thi đấu`
        ).toMatch(
          /(?:[01]\d|2[0-3]):[0-5]\d/
        );

        expect.soft(
          match,
          `${matchLabel}: Thiếu ngày thi đấu`
        ).toMatch(
          /\d{1,2}\/\d{1,2}/
        );

        expect.soft(
          match,
          `${matchLabel}: Thiếu thông tin đối đầu`
        ).toMatch(/\bVS\b/i);

        const score = match.match(
          /(\d+)\s*-\s*(\d+)/
        );

        if (score) {

          console.log(
            `Tỷ số: ${score[1]} - ${score[2]}`
          );

        } else {

          console.warn(
            `${matchLabel}: Chưa hiển thị tỷ số, cần xác nhận trạng thái trận`
          );

        }

      }

    }

    // =================================================
    // KIỂM TRA NHIỆT ĐỘ
    // =================================================

    if (widget.name === 'Tempo') {

      const temperature = data.match(
        /(-?\d+(?:[.,]\d+)?)\s*°/
      );

      expect.soft(
        temperature,
        `${label}: Thiếu nhiệt độ hợp lệ`
      ).not.toBeNull();

      if (temperature) {

        const value = Number(
          temperature[1].replace(',', '.')
        );

        expect.soft(
          Number.isFinite(value),
          `${label}: Nhiệt độ không phải số`
        ).toBe(true);

        console.log(`Nhiệt độ: ${value}°`);

        // Cảnh báo giá trị bất thường,
        // chưa dùng làm điều kiện FAIL nghiệp vụ.

        if (value < -50 || value > 60) {

          console.warn(
            `${label}: Nhiệt độ bất thường ${value}°`
          );

        }

      }

    }

    // =================================================
    // KIỂM TRA TỶ GIÁ
    // =================================================

    if (widget.name === 'Taxa de câmbio') {

      const currencies = data
        .replace(widget.name, '')
        .trim()
        .split(/(?=\b[A-Z]{3}\b)/)
        .map(item => item.trim())
        .filter(Boolean);

      const currencyCodes: string[] = [];

      console.log(
        `Tổng số loại tiền tệ: ${currencies.length}`
      );

      expect.soft(
        currencies.length,
        `${label}: Không có dữ liệu tiền tệ`
      ).toBeGreaterThan(0);

      for (const currency of currencies) {

        const code =
          currency.match(/^[A-Z]{3}\b/)?.[0] ?? '';

        expect.soft(
          code,
          `${label}: Mã tiền tệ không hợp lệ`
        ).toMatch(/^[A-Z]{3}$/);

        currencyCodes.push(code);

        const buy = currency.match(
          /Compra\s+(-?\d+(?:[.,]\d+)?)/i
        );

        const sell = currency.match(
          /Venda\s+(-?\d+(?:[.,]\d+)?)/i
        );

        expect.soft(
          buy,
          `${label} - ${code}: Thiếu tỷ giá mua`
        ).not.toBeNull();

        expect.soft(
          sell,
          `${label} - ${code}: Thiếu tỷ giá bán`
        ).not.toBeNull();

        if (buy && sell) {

          const buyValue = Number(
            buy[1].replace(',', '.')
          );

          const sellValue = Number(
            sell[1].replace(',', '.')
          );

          expect.soft(
            Number.isFinite(buyValue) &&
            buyValue > 0,
            `${code}: Tỷ giá mua không hợp lệ`
          ).toBe(true);

          expect.soft(
            Number.isFinite(sellValue) &&
            sellValue > 0,
            `${code}: Tỷ giá bán không hợp lệ`
          ).toBe(true);

          console.log(
            `${code} | Mua: ${buyValue} | Bán: ${sellValue}`
          );

        }

      }

      const duplicates = currencyCodes.filter(
        (code, index) =>
          currencyCodes.indexOf(code) !== index
      );

      expect.soft(
        duplicates,
        `${label}: Trùng mã tiền tệ`
      ).toHaveLength(0);

    }

  }

}

// =====================================================
// 13. CHUYỂN NGÀY ĐĂNG THÀNH THỜI GIAN
// =====================================================

function parsePublishedDate(text: string) {

  const match = text.match(datePattern);

  if (!match) {
    return null;
  }

  const [
    ,
    day,
    month,
    year,
    hour,
    minute
  ] = match;

  const calendar = new Date(
    Date.UTC(
      Number(year),
      Number(month) - 1,
      Number(day),
      Number(hour),
      Number(minute)
    )
  );

  const validCalendar =
    calendar.getUTCFullYear() === Number(year) &&
    calendar.getUTCMonth() + 1 === Number(month) &&
    calendar.getUTCDate() === Number(day) &&
    calendar.getUTCHours() === Number(hour) &&
    calendar.getUTCMinutes() === Number(minute);

  if (!validCalendar) {
    return null;
  }

  // Mozambique sử dụng UTC+2

  const publishedDate = new Date(
    `${year}-${month}-${day}T${hour}:${minute}:00+02:00`
  );

  if (!Number.isFinite(publishedDate.getTime())) {
    return null;
  }

  return {
    text: match[0],
    timestamp: publishedDate.getTime()
  };

}

// =====================================================
// 14. KIỂM TRA THỜI GIAN ĐĂNG BÀI
// =====================================================

async function checkArticleDates(
  page: Page,
  config: SourceConfig,
  pageNumber: number,
  currentTime: number
) {

  printHeader(
    `${config.name} - THỜI GIAN TRANG ${pageNumber}`
  );

  const articles = page.locator(articleSelector);

  await expect(
    articles.first(),
    'Không có bài viết'
  ).toBeVisible();

  const total = await articles.count();

  let validArticles = 0;
  let oldArticles = 0;
  let invalidDates = 0;
  let futureDates = 0;

  const timestamps: number[] = [];

  for (let i = 0; i < total; i++) {

    const info = await getArticleInfo(
      articles.nth(i)
    );

    const label =
      `${config.name} - Trang ${pageNumber} - Bài ${i + 1}`;

    console.log(`\n========== ${label} ==========`);
    console.log(`Tiêu đề: ${info.title}`);

    const published = parsePublishedDate(
      info.data
    );

    expect.soft(
      published,
      `${label}: Thiếu hoặc sai định dạng ngày đăng`
    ).not.toBeNull();

    if (!published) {

      invalidDates++;

      console.error(
        'FAIL - Ngày đăng không hợp lệ'
      );

      continue;

    }

    console.log(
      `Ngày đăng: ${published.text}`
    );

    timestamps.push(published.timestamp);

    const ageDays =
      (currentTime - published.timestamp) / DAY_MS;

    // Kiểm tra ngày đăng trong tương lai

    expect.soft(
      ageDays,
      `${label}: Ngày đăng nằm trong tương lai`
    ).toBeGreaterThanOrEqual(0);

    if (ageDays < 0) {

      futureDates++;

      console.error(
        'FAIL - Ngày đăng trong tương lai'
      );

      continue;

    }

    console.log(
      `Đã đăng: ${ageDays.toFixed(2)} ngày`
    );

    // Kiểm tra bài viết quá 7 ngày

    expect.soft(
      ageDays,
      `${label}: ${info.title} - Đã đăng ${ageDays.toFixed(2)} ngày`
    ).toBeLessThanOrEqual(config.maxDays);

    if (ageDays > config.maxDays) {

      oldArticles++;

      console.error(
        `FAIL - Bài viết quá ${config.maxDays} ngày`
      );

    } else {

      validArticles++;

      console.log(
        'PASS - Thời gian đăng hợp lệ'
      );

    }

  }

  // Kiểm tra thứ tự bài mới đến bài cũ
  // Chỉ áp dụng khi được xác nhận nghiệp vụ

  if (config.checkDateOrder) {

    for (let i = 1; i < timestamps.length; i++) {

      expect.soft(
        timestamps[i],
        `Trang ${pageNumber}: Sai thứ tự ngày đăng`
      ).toBeLessThanOrEqual(
        timestamps[i - 1]
      );

    }

  }

  console.log('\n===== TỔNG KẾT TRANG =====');

  console.log(`Nguồn tin: ${config.name}`);
  console.log(`Trang: ${pageNumber}`);
  console.log(`Tổng số bài viết: ${total}`);
  console.log(`Bài viết trong hạn: ${validArticles}`);
  console.log(`Bài viết quá hạn: ${oldArticles}`);
  console.log(`Ngày đăng không hợp lệ: ${invalidDates}`);
  console.log(`Ngày đăng tương lai: ${futureDates}`);

  return {
    total,
    validArticles,
    oldArticles,
    invalidDates,
    futureDates
  };

}

// =====================================================
// 15. KIỂM TRA CHỨC NĂNG PHÂN TRANG
// =====================================================

async function checkPagination(
  page: Page,
  config: SourceConfig
) {

  printHeader(
    `${config.name} - KIỂM TRA PHÂN TRANG`
  );

  const nextButton = getNextButton(page);

  const previousButton = getPreviousButton(page);

  // -------------------------------------------------
  // TRANG 1
  // -------------------------------------------------

  const firstPageKeys =
    await getArticleKeys(page);

  expect(
    firstPageKeys.length,
    'Trang 1 không có bài viết'
  ).toBeGreaterThan(0);

  console.log(`URL trang 1: ${page.url()}`);

  console.log(
    `Số bài viết trang 1: ${firstPageKeys.length}`
  );

  expect.soft(
    await isButtonAvailable(previousButton),
    'Trang 1 vẫn cho phép quay lại'
  ).toBe(false);

  // Nguồn tin chỉ có một trang

  if (config.maxPages === 1) {

    expect.soft(
      await isButtonAvailable(nextButton),
      'Nguồn chỉ có một trang nhưng vẫn cho phép đi tiếp'
    ).toBe(false);

    return;

  }

  // -------------------------------------------------
  // CHUYỂN SANG TRANG 2
  // -------------------------------------------------

  await goToNextPage(page, 2);

  await expect.poll(
    async () => {

      const keys = await getArticleKeys(page);

      return (
        keys.length > 0 &&
        JSON.stringify(keys) !==
        JSON.stringify(firstPageKeys)
      );

    },
    {
      message: 'Bài viết trang 2 không thay đổi',
      timeout: 10000
    }
  ).toBe(true);

  const secondPageKeys =
    await getArticleKeys(page);

  console.log(`URL trang 2: ${page.url()}`);

  console.log(
    `Số bài viết trang 2: ${secondPageKeys.length}`
  );

  // -------------------------------------------------
  // KIỂM TRA BÀI VIẾT TRÙNG GIỮA HAI TRANG
  // -------------------------------------------------

  const duplicates = secondPageKeys.filter(
    key => firstPageKeys.includes(key)
  );

  console.log(
    `Số bài viết trùng giữa hai trang: ${duplicates.length}`
  );

  if (duplicates.length > 0) {

    console.error(
      'Danh sách bài viết trùng:'
    );

    console.error(duplicates);

  }

  expect.soft(
    duplicates,
    'Có bài viết trùng giữa trang 1 và trang 2'
  ).toHaveLength(0);

  // -------------------------------------------------
  // KIỂM TRA NÚT TIẾP THEO TẠI TRANG 2
  // -------------------------------------------------

  if (config.expectNextOnPage2) {

    await expect.soft(
      nextButton,
      'Trang 2: Thiếu nút Próximo'
    ).toBeVisible();

    await expect.soft(
      nextButton,
      'Trang 2: Không thể thao tác Próximo'
    ).toBeEnabled();

  } else {

    expect.soft(
      await isButtonAvailable(nextButton),
      'Trang cuối vẫn cho phép đi tiếp'
    ).toBe(false);

  }

  // -------------------------------------------------
  // KIỂM TRA NÚT QUAY LẠI
  // -------------------------------------------------

  await expect(
    previousButton,
    'Trang 2: Thiếu nút Anterior'
  ).toBeVisible();

  await expect(
    previousButton,
    'Trang 2: Không thể thao tác Anterior'
  ).toBeEnabled();

  await previousButton.click();

  // Chấp nhận URL trang 1 có hoặc không có page-number

  await expect.poll(
    () => {

      const url = new URL(page.url());

      return url.searchParams.get(
        'page-number'
      ) ?? '1';

    },
    {
      message: 'Không quay lại đúng trang 1'
    }
  ).toBe('1');

  // -------------------------------------------------
  // KIỂM TRA DỮ LIỆU SAU KHI QUAY LẠI
  // -------------------------------------------------

  await expect.poll(
    async () => {

      return await getArticleKeys(page);

    },
    {
      message: 'Dữ liệu trang 1 không khớp ban đầu',
      timeout: 10000
    }
  ).toEqual(firstPageKeys);

  console.log(
    'PASS - Đã quay lại đúng danh sách trang 1'
  );

  await expect.soft(
    nextButton,
    'Thiếu nút Próximo sau khi quay lại'
  ).toBeVisible();

  expect.soft(
    await isButtonAvailable(previousButton),
    'Trang 1 vẫn cho phép quay lại'
  ).toBe(false);

  console.log('\n===== TỔNG KẾT PHÂN TRANG =====');

  console.log(`Nguồn tin: ${config.name}`);

  console.log(
    `Bài viết trang 1: ${firstPageKeys.length}`
  );

  console.log(
    `Bài viết trang 2: ${secondPageKeys.length}`
  );

  console.log(
    `Bài viết trùng lặp: ${duplicates.length}`
  );

}

// =====================================================
// 16. TỰ ĐỘNG TẠO TEST CHO TẤT CẢ NGUỒN TIN
// =====================================================

for (const config of sources) {

  test.describe(config.name, () => {

    // -------------------------------------------------
    // TEST 1 - KIỂM TRA GIAO DIỆN
    // -------------------------------------------------

    test(
      `${getTestId(config.startId)} - Kiểm tra giao diện ${config.name}`,
      async ({ page }) => {

        await openSource(page, config);

        for (
          let pageNumber = 1;
          pageNumber <= config.maxPages;
          pageNumber++
        ) {

          if (pageNumber > 1) {

            await goToNextPage(
              page,
              pageNumber
            );

          }

          await checkInterface(
            page,
            config,
            pageNumber
          );

        }

        printSummary(config.name);

      }
    );

    // -------------------------------------------------
    // TEST 2 - KIỂM TRA DỮ LIỆU
    // -------------------------------------------------

    test(
      `${getTestId(config.startId + 1)} - Kiểm tra dữ liệu ${config.name}`,
      async ({ page }) => {

        await openSource(page, config);

        let totalArticles = 0;

        for (
          let pageNumber = 1;
          pageNumber <= config.maxPages;
          pageNumber++
        ) {

          if (pageNumber > 1) {

            await goToNextPage(
              page,
              pageNumber
            );

          }

          totalArticles += await checkArticles(
            page,
            config,
            pageNumber
          );

          await checkWidgets(
            page,
            config,
            pageNumber
          );

        }

        console.log(
          `Tổng số bài viết đã kiểm tra: ${totalArticles}`
        );

        printSummary(config.name);

      }
    );

    // -------------------------------------------------
    // TEST 3 - KIỂM TRA THỜI GIAN ĐĂNG BÀI
    // -------------------------------------------------

    test(
      `${getTestId(config.startId + 2)} - Kiểm tra thời gian đăng bài ${config.name}`,
      async ({ page }) => {

        test.skip(
          !config.checkDate,
          'Không áp dụng kiểm tra ngày đăng theo cấu hình'
        );

        await openSource(page, config);

        const currentTime = Date.now();

        let totalArticles = 0;
        let validArticles = 0;
        let oldArticles = 0;
        let invalidDates = 0;
        let futureDates = 0;

        for (
          let pageNumber = 1;
          pageNumber <= config.maxPages;
          pageNumber++
        ) {

          if (pageNumber > 1) {

            await goToNextPage(
              page,
              pageNumber
            );

          }

          const result = await checkArticleDates(
            page,
            config,
            pageNumber,
            currentTime
          );

          totalArticles += result.total;
          validArticles += result.validArticles;
          oldArticles += result.oldArticles;
          invalidDates += result.invalidDates;
          futureDates += result.futureDates;

        }

        printHeader(
          'TỔNG KẾT THỜI GIAN ĐĂNG BÀI'
        );

        console.log(`Nguồn tin: ${config.name}`);

        console.log(
          `Tổng số bài viết: ${totalArticles}`
        );

        console.log(
          `Bài viết trong hạn: ${validArticles}`
        );

        console.log(
          `Bài viết quá ${config.maxDays} ngày: ${oldArticles}`
        );

        console.log(
          `Ngày đăng không hợp lệ: ${invalidDates}`
        );

        console.log(
          `Ngày đăng trong tương lai: ${futureDates}`
        );

        printSummary(config.name);

      }
    );

    // -------------------------------------------------
    // TEST 4 - KIỂM TRA CHỨC NĂNG PHÂN TRANG
    // -------------------------------------------------

    test(
      `${getTestId(config.startId + 3)} - Kiểm tra chức năng phân trang ${config.name}`,
      async ({ page }) => {

        await openSource(page, config);

        await checkPagination(
          page,
          config
        );

        printSummary(config.name);

      }
    );

  });

}
