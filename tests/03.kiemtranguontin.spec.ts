import { test, expect, type Page, type Locator } from '@playwright/test';
import { sources, type SourceConfig } from '../data/sources';

// =====================================================
// 1. CẤU HÌNH CHUNG
// =====================================================

const BASE_URL = 'http://olamoz.co.mz/';

const ARTICLE_SELECTOR =
  '.row.highlight article:visible, .row.post-list article:visible';

const INVALID_DATA = /\b(null|undefined|NaN)\b/i;

const DATE_PATTERN =
  /(\d{1,2})\/(\d{1,2})\/(\d{4})\s+(\d{1,2}):(\d{2})/;

const RELATIVE_PATTERN =
  /(\d+)\s*(segundos?|minutos?|horas?|dias?|semanas?|m[eê]s|meses|anos?)\s+atr[aá]s/i;

const DAY_MS = 24 * 60 * 60 * 1000;

test.setTimeout(240000);

// =====================================================
// 2. KHAI BÁO KIỂU DỮ LIỆU
// =====================================================

type ArticleData = {
  title: string;
  text: string;
  lines: string[];
  href: string;
  key: string;
  images: {
    src: string;
    loaded: boolean;
  }[];
};

type GroupResult = {
  name: string;
  status: string;
  errors: number;
};

type TestResult = {
  errors: string[];
  technicalErrors: string[];
  warnings: string[];
  groups: GroupResult[];
  totalArticles: number;
  validArticles: number;
  oldArticles: number;
  invalidDates: number;
  futureDates: number;
  duplicateArticles: number;
  checkedPages: number;
};

// =====================================================
// 3. CÁC HÀM HỖ TRỢ
// =====================================================

function normalize(text: string) {
  return text.replace(/\s+/g, ' ').trim();
}

function printHeader(title: string) {
  console.log('\n========================================');
  console.log(title);
  console.log('========================================');
}

function check(
  condition: boolean,
  message: string,
  result: TestResult
) {
  if (!condition && !result.errors.includes(message)) {
    result.errors.push(message);
    console.error(`[FAIL] ${message}`);
  }

  return condition;
}

function warning(
  message: string,
  result: TestResult
) {
  if (!result.warnings.includes(message)) {
    result.warnings.push(message);
    console.warn(`[WARNING] ${message}`);
  }
}

function totalErrors(result: TestResult) {
  return (
    result.errors.length +
    result.technicalErrors.length
  );
}

async function waitVisible(
  locator: Locator,
  timeout = 5000
) {
  return locator.waitFor({
    state: 'visible',
    timeout
  })
    .then(() => true)
    .catch(() => false);
}

function isValidUrl(value: string) {
  if (!value.trim() || value.startsWith('#')) {
    return false;
  }

  try {
    const url = new URL(value, BASE_URL);

    return ['http:', 'https:'].includes(url.protocol);
  } catch {
    return false;
  }
}

function getArticleKey(
  href: string,
  title: string,
  currentUrl: string
) {
  if (isValidUrl(href)) {
    const url = new URL(href, currentUrl);

    url.hash = '';

    url.pathname = url.pathname.replace(
      /;jsessionid=[^/;]+/gi,
      ''
    );

    return url.href;
  }

  return normalize(title).toLowerCase();
}

// =====================================================
// 4. KIỂM TRA THEO TỪNG NHÓM
// =====================================================

async function runGroup(
  name: string,
  result: TestResult,
  action: () => Promise<void> | void
) {
  const before = totalErrors(result);

  printHeader(name);

  try {
    await test.step(name, async () => {
      await action();
    });
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : String(error);

    const detail = `${name}: ${message}`;

    if (!result.technicalErrors.includes(detail)) {
      result.technicalErrors.push(detail);
    }

    console.error(`[TECHNICAL ERROR] ${detail}`);
  }

  const errors = totalErrors(result) - before;

  const status = errors === 0 ? 'PASS' : 'FAIL';

  result.groups.push({
    name,
    status,
    errors
  });

  console.log(`[${status}] ${name}: ${errors} lỗi`);
}

function blocked(
  name: string,
  reason: string,
  result: TestResult
) {
  result.groups.push({
    name,
    status: 'BLOCKED',
    errors: 0
  });

  console.log(`[BLOCKED] ${name}: ${reason}`);
}

// =====================================================
// 5. GHI NHẬN LỖI WEBSITE
// =====================================================

function monitorWebsite(
  page: Page,
  result: TestResult
) {
  page.on('pageerror', error => {
    warning(
      `JavaScript: ${error.message}`,
      result
    );
  });

  page.on('requestfailed', request => {
    const errorText =
      request.failure()?.errorText ?? '';

    const url = request.url().replace(
      /;jsessionid=[^/?;]+/gi,
      ''
    );

    warning(
      `Request lỗi: ${url} - ${errorText}`,
      result
    );
  });

  page.on('response', response => {
    const status = response.status();

    const type =
      response.request().resourceType();

    if (
      ['xhr', 'fetch'].includes(type) &&
      status >= 400
    ) {
      warning(
        `API lỗi ${status}: ${response.url()}`,
        result
      );
    }
  });
}

// =====================================================
// 6. CLICK VÀ KIỂM TRA HTTP RESPONSE
// =====================================================

async function clickNavigation(
  page: Page,
  locator: Locator
) {
  const responsePromise = page.waitForResponse(
    response =>
      response.request().isNavigationRequest() &&
      response.request().frame() === page.mainFrame() &&
      response.status() >= 200 &&
      (
        response.status() < 300 ||
        response.status() >= 400
      ),
    { timeout: 15000 }
  ).catch(() => null);

  let clickError: unknown;

  try {
    await locator.click({
      timeout: 15000
    });
  } catch (error) {
    clickError = error;
  }

  const response = await responsePromise;

  // Dừng ngay nếu website trả về HTTP lỗi
  if (response && response.status() >= 400) {
    throw new Error(
      `HTTP ${response.status()}: ${response.url()}`
    );
  }

  if (clickError) {
    throw clickError;
  }

  if (!response) {
    throw new Error(
      'Không nhận được HTTP response khi chuyển trang'
    );
  }

  if (page.url().startsWith('chrome-error://')) {
    throw new Error('Trình duyệt không tải được trang');
  }

  console.log(`HTTP status: ${response.status()}`);

  await page.waitForLoadState('domcontentloaded');

  return response;
}

// =====================================================
// 7. TRUY CẬP NGUỒN TIN
// =====================================================

async function openSource(
  page: Page,
  config: SourceConfig
) {
  const homeResponse = await page.goto(BASE_URL, {
    waitUntil: 'domcontentloaded',
    timeout: 30000
  });

  if (!homeResponse) {
    throw new Error(
      'Không nhận được phản hồi từ Home'
    );
  }

  if (homeResponse.status() >= 400) {
    throw new Error(
      `Home trả về HTTP ${homeResponse.status()}`
    );
  }

  console.log('[PASS] Truy cập Home');

  const sourceLinks = page.getByRole('link', {
    name: config.name,
    exact: true
  });

  const nextSlide = page.getByRole('button', {
    name: 'Next slide',
    exact: true
  }).first();

  // Tìm nguồn tin trong danh sách slide
  for (let slide = 0; slide < 20; slide++) {
    const total = await sourceLinks.count();

    for (let i = 0; i < total; i++) {
      const link = sourceLinks.nth(i);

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

      await clickNavigation(page, link);

      await expect(
        page,
        `Sai URL nguồn tin ${config.name}`
      ).toHaveURL(/\/source\//);

      console.log(`[PASS] Truy cập ${config.name}`);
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
      `Tìm nguồn tin tại slide ${slide + 2}`
    );
  }

  throw new Error(
    `Không tìm thấy nguồn tin ${config.name}`
  );
}

// =====================================================
// 8. KIỂM TRA GIAO DIỆN
// =====================================================

async function checkInterface(
  page: Page,
  config: SourceConfig,
  pageNumber: number,
  result: TestResult
) {
  const sections = [
    'Listas de Origens',
    config.name
  ];

  for (const name of sections) {
    const section = page.getByText(name, {
      exact: true
    }).filter({
      visible: true
    }).first();

    const visible = await waitVisible(section);

    check(
      visible,
      `Trang ${pageNumber}: Thiếu ${name}`,
      result
    );

    if (visible) {
      console.log(`[PASS] Hiển thị ${name}`);
    }
  }
}

// =====================================================
// 9. LẤY DỮ LIỆU BÀI VIẾT
// Dùng chung dữ liệu cho các bước kiểm tra
// =====================================================

async function getArticles(
  page: Page,
  config: SourceConfig,
  pageNumber: number,
  result: TestResult,
  checkImages = true
): Promise<ArticleData[]> {

  const articles = page.locator(ARTICLE_SELECTOR);

  if (!(await waitVisible(articles.first(), 10000))) {
    check(
      false,
      `Trang ${pageNumber}: Không có bài viết`,
      result
    );

    return [];
  }

  const total = await articles.count();

  const data: ArticleData[] = [];

  console.log(`Số bài viết tìm thấy: ${total}`);

  for (let i = 0; i < total; i++) {
    const article = articles.nth(i);

    const info = await article.evaluate(element => {
      const text = (element as HTMLElement).innerText;

      const lines = text
        .split('\n')
        .map(line => line.trim())
        .filter(Boolean);

      const heading = element.querySelector(
        'h1, h2, h3, h4, h5, h6'
      );

      const title =
        heading?.textContent?.trim() ||
        lines[0] ||
        '';

      const links = Array.from(
        element.querySelectorAll('a[href]')
      ).map(link => ({
        text: (link.textContent ?? '')
          .replace(/\s+/g, ' ')
          .trim(),

        href: link.getAttribute('href') ?? ''
      }));

      return {
        text,
        lines,
        title,
        links
      };
    });

    const title = normalize(info.title);

    const titleLink = info.links.find(
      link =>
        link.text === title &&
        isValidUrl(link.href)
    );

    const newsLink = info.links.find(
      link =>
        /\/news\//i.test(link.href) &&
        isValidUrl(link.href)
    );

    const href =
      titleLink?.href ??
      newsLink?.href ??
      '';

    const images: ArticleData['images'] = [];

    // Kiểm tra hình ảnh
    if (config.checkImage && checkImages) {
      const imageElements =
        article.locator('img:visible');

      const imageCount =
        await imageElements.count();

      for (let j = 0; j < imageCount; j++) {
        const image = imageElements.nth(j);

        await image.scrollIntoViewIfNeeded({
          timeout: 3000
        }).catch(() => {});

        // Chờ ảnh tải tối đa 3 giây
        await image.evaluate(element => {
          const img = element as HTMLImageElement;

          if (img.complete) {
            return Promise.resolve();
          }

          return new Promise<void>(resolve => {
            const finish = () => {
              clearTimeout(timer);

              img.removeEventListener('load', finish);
              img.removeEventListener('error', finish);

              resolve();
            };

            const timer = setTimeout(finish, 3000);

            img.addEventListener('load', finish);
            img.addEventListener('error', finish);
          });
        });

        const imageData = await image.evaluate(element => {
          const img = element as HTMLImageElement;

          return {
            src:
              img.currentSrc ||
              img.getAttribute('src') ||
              '',

            loaded:
              img.complete &&
              img.naturalWidth > 0 &&
              img.naturalHeight > 0
          };
        });

        images.push(imageData);
      }
    }

    data.push({
      title,
      text: info.text,
      lines: info.lines,
      href,
      key: getArticleKey(
        href,
        title,
        page.url()
      ),
      images
    });
  }

  return data;
}

// =====================================================
// 10. KIỂM TRA DỮ LIỆU BÀI VIẾT
// =====================================================

function checkArticles(
  articles: ArticleData[],
  config: SourceConfig,
  pageNumber: number,
  result: TestResult
) {
  result.totalArticles += articles.length;

  let passedArticles = 0;
  let failedArticles = 0;

  const keys = new Set<string>();

  for (let i = 0; i < articles.length; i++) {
    const article = articles[i];

    const label =
      `Trang ${pageNumber} - Bài ${i + 1}`;

    const before = totalErrors(result);

    console.log(`\n--- BÀI VIẾT ${i + 1} ---`);
    console.log(`Tiêu đề: ${article.title}`);
    console.log(`URL: ${article.href}`);

    // Tiêu đề và nội dung
    check(
      article.title !== '' &&
      article.text.trim() !== '',
      `${label}: Thiếu tiêu đề hoặc dữ liệu`,
      result
    );

    check(
      !INVALID_DATA.test(article.text),
      `${label}: Chứa null, undefined hoặc NaN`,
      result
    );

    // Chuyên mục
    if (config.checkCategory) {
      const category = article.lines.find(
        line =>
          normalize(line) !== article.title &&
          !line.toLowerCase().includes(
            config.name.toLowerCase()
          ) &&
          !DATE_PATTERN.test(line) &&
          !RELATIVE_PATTERN.test(line)
      ) ?? '';

      check(
        category !== '',
        `${label}: Thiếu chuyên mục`,
        result
      );

      console.log(
        `Chuyên mục: ${category || 'Không tìm thấy'}`
      );
    }

    // Tên nguồn tin
    if (config.checkSourceName) {
      check(
        normalize(article.text)
          .toLowerCase()
          .includes(
            normalize(config.name).toLowerCase()
          ),
        `${label}: Sai hoặc thiếu nguồn tin ${config.name}`,
        result
      );
    }

    // URL bài viết
    if (config.checkArticleLink) {
      check(
        isValidUrl(article.href),
        `${label}: URL bài viết không hợp lệ`,
        result
      );
    }

    // Hình ảnh bài viết
    if (config.checkImage) {
      check(
        article.images.length > 0,
        `${label}: Không có hình ảnh`,
        result
      );

      for (const image of article.images) {
        check(
          image.src !== '' && image.loaded,
          `${label}: Ảnh không tải được - ${image.src}`,
          result
        );
      }
    }

    // Trùng bài viết trong cùng trang
    if (keys.has(article.key)) {
      result.duplicateArticles++;

      check(
        false,
        `${label}: Bài viết trùng - ${article.title}`,
        result
      );
    }

    keys.add(article.key);

    if (totalErrors(result) === before) {
      passedArticles++;

      console.log('[PASS] Dữ liệu bài viết');
    } else {
      failedArticles++;

      console.log('[FAIL] Dữ liệu bài viết');
    }
  }

  console.log('\n===== TỔNG KẾT BÀI VIẾT =====');
  console.log(`Tổng bài viết: ${articles.length}`);
  console.log(`Bài viết PASS: ${passedArticles}`);
  console.log(`Bài viết FAIL: ${failedArticles}`);
}

// =====================================================
// 11. CHUYỂN ĐỔI THỜI GIAN ĐĂNG
// Hỗ trợ ngày giờ đầy đủ và thời gian tương đối
// =====================================================

function parsePublishedDate(
  text: string,
  currentTime: number
) {
  // Dạng 1: 04/12/2026 08:30
  const match = text.match(DATE_PATTERN);

  if (match) {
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

    const valid =
      calendar.getUTCFullYear() === Number(year) &&
      calendar.getUTCMonth() + 1 === Number(month) &&
      calendar.getUTCDate() === Number(day) &&
      calendar.getUTCHours() === Number(hour) &&
      calendar.getUTCMinutes() === Number(minute);

    if (!valid) {
      return null;
    }

    // Mozambique sử dụng múi giờ UTC+2
    return {
      text: match[0],
      timestamp:
        calendar.getTime() - 2 * 60 * 60 * 1000,
      approximate: false
    };
  }

  // Dạng 2: 3 dias atrás, 2 horas atrás
  const relative = text.match(RELATIVE_PATTERN);

  if (relative) {
    const value = Number(relative[1]);

    const unit = relative[2].toLowerCase();

    let milliseconds = 0;

    if (unit.startsWith('segundo')) {
      milliseconds = value * 1000;

    } else if (unit.startsWith('minuto')) {
      milliseconds = value * 60 * 1000;

    } else if (unit.startsWith('hora')) {
      milliseconds = value * 60 * 60 * 1000;

    } else if (unit.startsWith('dia')) {
      milliseconds = value * DAY_MS;

    } else if (unit.startsWith('semana')) {
      milliseconds = value * 7 * DAY_MS;

    } else if (/^(m[eê]s|meses)$/.test(unit)) {
      milliseconds = value * 30 * DAY_MS;

    } else if (unit.startsWith('ano')) {
      milliseconds = value * 365 * DAY_MS;
    }

    return {
      text: relative[0],
      timestamp: currentTime - milliseconds,
      approximate: true
    };
  }

  // Không nhận diện được định dạng
  return null;
}

// =====================================================
// 12. KIỂM TRA THỜI GIAN ĐĂNG BÀI
// =====================================================

function checkArticleDates(
  articles: ArticleData[],
  config: SourceConfig,
  pageNumber: number,
  currentTime: number,
  result: TestResult
) {
  if (!config.checkDate) {
    return;
  }

  let valid = 0;
  let old = 0;
  let invalid = 0;
  let future = 0;

  const timestamps: number[] = [];

  const overdue: string[] = [];
  const invalidList: string[] = [];
  const futureList: string[] = [];

  for (let i = 0; i < articles.length; i++) {
    const article = articles[i];

    const published = parsePublishedDate(
      article.text,
      currentTime
    );

    if (!published) {
      invalid++;
      result.invalidDates++;

      invalidList.push(
        `Bài ${i + 1}: ${article.title}`
      );

      // In dữ liệu gốc để xác định định dạng thực tế
      console.error(
        `[FAIL] Không đọc được ngày đăng: ${article.title}`
      );

      console.log(
        'Dữ liệu gốc:',
        JSON.stringify(article.lines)
      );

      continue;
    }

    timestamps.push(published.timestamp);

    const ageDays =
      (currentTime - published.timestamp) / DAY_MS;

    console.log(
      `${article.title} | ${published.text} | ${
        published.approximate ? 'Khoảng ' : ''
      }${ageDays.toFixed(2)} ngày`
    );

    // Ngày đăng trong tương lai
    if (ageDays < 0) {
      future++;
      result.futureDates++;

      futureList.push(
        `${article.title} - ${published.text}`
      );

    // Bài viết quá hạn
    } else if (ageDays > config.maxDays) {
      old++;
      result.oldArticles++;

      overdue.push(
        `${article.title} - ${ageDays.toFixed(2)} ngày`
      );

      console.error(
        `[FAIL] Bài viết quá ${config.maxDays} ngày`
      );

    } else {
      valid++;
      result.validArticles++;

      console.log('[PASS] Thời gian đăng hợp lệ');

      if (
        published.approximate &&
        ageDays === config.maxDays
      ) {
        warning(
          `Trang ${pageNumber}: Bài "${article.title}" nằm sát ngưỡng ${config.maxDays} ngày, thời gian hiển thị chỉ mang tính tương đối`,
          result
        );
      }
    }
  }

  // Gộp lỗi theo từng nhóm
  check(
    invalidList.length === 0,
    `Trang ${pageNumber}: Có ${invalidList.length} bài không đọc được ngày đăng:\n${invalidList.join('\n')}`,
    result
  );

  check(
    overdue.length === 0,
    `Trang ${pageNumber}: Có ${overdue.length} bài quá ${config.maxDays} ngày:\n${overdue.join('\n')}`,
    result
  );

  check(
    futureList.length === 0,
    `Trang ${pageNumber}: Có ${futureList.length} bài đăng trong tương lai:\n${futureList.join('\n')}`,
    result
  );

  // Kiểm tra thứ tự ngày đăng nếu cấu hình yêu cầu
  if (config.checkDateOrder) {
    for (let i = 1; i < timestamps.length; i++) {
      check(
        timestamps[i] <= timestamps[i - 1],
        `Trang ${pageNumber}: Sai thứ tự ngày đăng tại vị trí ${i + 1}`,
        result
      );
    }
  }

  console.log('\n===== THỐNG KÊ THỜI GIAN =====');
  console.log(`Tổng bài viết: ${articles.length}`);
  console.log(`Bài trong hạn: ${valid}`);
  console.log(`Bài quá hạn: ${old}`);
  console.log(`Ngày không hợp lệ: ${invalid}`);
  console.log(`Ngày tương lai: ${future}`);
}

// =====================================================
// 13. KIỂM TRA BÓNG ĐÁ - FUTEBOL
// =====================================================

function checkFootball(
  data: string,
  label: string,
  result: TestResult
) {
  const lines = data
    .split('\n')
    .map(line => line.trim())
    .filter(Boolean);

  let totalMatches = 0;

  for (let i = 0; i < lines.length; i++) {
    if (lines[i].toUpperCase() !== 'VS') {
      continue;
    }

    totalMatches++;

    const time = lines[i - 3] ?? '';
    const date = lines[i - 2] ?? '';
    const team1 = lines[i - 1] ?? '';
    const team2 = lines[i + 1] ?? '';
    const score1 = lines[i + 2] ?? '';
    const separator = lines[i + 3] ?? '';
    const score2 = lines[i + 4] ?? '';

    const matchLabel =
      `${label} - Trận ${totalMatches}`;

    // Giờ thi đấu
    check(
      /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time),
      `${matchLabel}: Giờ thi đấu không hợp lệ`,
      result
    );

    // Ngày thi đấu
    check(
      /^(?:0?[1-9]|[12]\d|3[01])\/(?:0?[1-9]|1[0-2])$/.test(date),
      `${matchLabel}: Ngày thi đấu không hợp lệ`,
      result
    );

    // Tên hai đội bóng
    check(
      team1 !== '' &&
      team2 !== '' &&
      team1 !== team2,
      `${matchLabel}: Tên đội bóng không hợp lệ`,
      result
    );

    // Tỷ số
    check(
      /^\d+$/.test(score1) &&
      /^\d+$/.test(score2) &&
      separator === '-',
      `${matchLabel}: Tỷ số không hợp lệ`,
      result
    );

    console.log(
      `${time} ${date} | ${team1} ${score1} - ${score2} ${team2}`
    );
  }

  check(
    totalMatches > 0,
    `${label}: Không có trận đấu`,
    result
  );

  console.log(`Tổng số trận đấu: ${totalMatches}`);
}

// =====================================================
// 14. KIỂM TRA THỜI TIẾT - TEMPO
// =====================================================

function checkWeather(
  data: string,
  label: string,
  result: TestResult
) {
  const temperature = data.match(
    /(-?\d+(?:[.,]\d+)?)\s*°/
  );

  if (!temperature) {
    check(
      false,
      `${label}: Thiếu nhiệt độ hợp lệ`,
      result
    );

    console.log(`Dữ liệu thực tế: ${data}`);

    return;
  }

  const value = Number(
    temperature[1].replace(',', '.')
  );

  check(
    Number.isFinite(value) &&
    value >= -50 &&
    value <= 60,
    `${label}: Nhiệt độ bất thường ${value}`,
    result
  );

  check(
    /janeiro|fevereiro|março|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro/i.test(data),
    `${label}: Thiếu thông tin ngày tháng`,
    result
  );

  check(
    data.includes('Africa/Maputo'),
    `${label}: Sai hoặc thiếu múi giờ`,
    result
  );

  console.log(`Nhiệt độ: ${value}°C`);
  console.log(data);
}

// =====================================================
// 15. KIỂM TRA TỶ GIÁ - TAXA DE CÂMBIO
// =====================================================

function checkCurrency(
  data: string,
  label: string,
  result: TestResult
) {
  const lines = data
    .split('\n')
    .map(line => line.trim())
    .filter(Boolean);

  const currencies = new Map<string, string>();

  let total = 0;
  let repeated = 0;

  for (let i = 0; i < lines.length; i++) {
    const code = lines[i];

    if (!/^[A-Z]{3}$/.test(code)) {
      continue;
    }

    total++;

    const block: string[] = [];

    for (let j = i + 1; j < lines.length; j++) {
      if (/^[A-Z]{3}$/.test(lines[j])) {
        break;
      }

      block.push(lines[j]);
    }

    const text = block.join(' ');

    const buy = text.match(
      /Compra\s*:?\s*(-?\d+(?:[.,]\d+)?)/i
    );

    const sell = text.match(
      /Venda\s*:?\s*(-?\d+(?:[.,]\d+)?)/i
    );

    if (!buy || !sell) {
      check(
        false,
        `${label} - ${code}: Thiếu tỷ giá mua hoặc bán`,
        result
      );

      continue;
    }

    const buyValue = Number(
      buy[1].replace(',', '.')
    );

    const sellValue = Number(
      sell[1].replace(',', '.')
    );

    // Tỷ giá phải là số dương
    check(
      Number.isFinite(buyValue) &&
      buyValue > 0 &&
      Number.isFinite(sellValue) &&
      sellValue > 0,
      `${label} - ${code}: Tỷ giá không hợp lệ`,
      result
    );

    // Giá mua không lớn hơn giá bán
    check(
      buyValue <= sellValue,
      `${label} - ${code}: Giá mua lớn hơn giá bán`,
      result
    );

    const value = `${buyValue}|${sellValue}`;

    if (currencies.has(code)) {
      repeated++;

      // Mã tiền tệ lặp nhưng giá trị khác nhau
      check(
        currencies.get(code) === value,
        `${label} - ${code}: Tỷ giá không đồng nhất`,
        result
      );

    } else {
      currencies.set(code, value);

      console.log(
        `${code} | Mua: ${buyValue} | Bán: ${sellValue}`
      );
    }
  }

  check(
    total > 0,
    `${label}: Không có dữ liệu tỷ giá`,
    result
  );

  // Carousel có thể tạo lượt hiển thị lặp
  if (repeated > 0) {
    warning(
      `${label}: Có ${repeated} lượt mã tiền tệ lặp`,
      result
    );
  }

  console.log(`Tổng lượt hiển thị: ${total}`);
  console.log(`Số loại tiền tệ: ${currencies.size}`);
  console.log(`Số lượt lặp: ${repeated}`);
}

// =====================================================
// 16. KIỂM TRA CÁC TIỆN ÍCH
// =====================================================

async function checkWidgets(
  page: Page,
  config: SourceConfig,
  pageNumber: number,
  result: TestResult
) {
  if (!config.checkWidgets) {
    return;
  }

  const widgets = [
    'Futebol',
    'Tempo',
    'Taxa de câmbio'
  ];

  for (const name of widgets) {
    const label =
      `Trang ${pageNumber} - ${name}`;

    await runGroup(label, result, async () => {
      // Sử dụng cách tìm dữ liệu tương tự file 02
      const section = page.locator('div')
        .filter({
          hasText: name
        })
        .filter({
          hasText: /\d/
        })
        .last();

      const visible =
        await waitVisible(section, 5000);

      if (!visible) {
        check(
          false,
          `${label}: Thiếu tiện ích hoặc dữ liệu`,
          result
        );

        return;
      }

      const data = await section.innerText();

      if (data.replace(name, '').trim() === '') {
        check(
          false,
          `${label}: Dữ liệu rỗng`,
          result
        );

        return;
      }

      if (INVALID_DATA.test(data)) {
        check(
          false,
          `${label}: Chứa null, undefined hoặc NaN`,
          result
        );

        console.log(`Dữ liệu thực tế: ${data}`);

        return;
      }

      if (name === 'Futebol') {
        checkFootball(data, label, result);

      } else if (name === 'Tempo') {
        checkWeather(data, label, result);

      } else {
        checkCurrency(data, label, result);
      }
    });
  }
}

// =====================================================
// 17. KIỂM TRA TỪNG TRANG
// =====================================================

async function checkSourcePage(
  page: Page,
  config: SourceConfig,
  pageNumber: number,
  currentTime: number,
  result: TestResult
) {
  printHeader(
    `${config.name} - KIỂM TRA TRANG ${pageNumber}`
  );

  // Bước 1: Giao diện
  await runGroup(
    `Trang ${pageNumber} - Giao diện`,
    result,
    async () => {
      await checkInterface(
        page,
        config,
        pageNumber,
        result
      );
    }
  );

  // Bước 2: Lấy dữ liệu bài viết một lần
  let articles: ArticleData[] = [];

  await runGroup(
    `Trang ${pageNumber} - Danh sách bài viết`,
    result,
    async () => {
      articles = await getArticles(
        page,
        config,
        pageNumber,
        result
      );
    }
  );

  // Bước 3: Kiểm tra dữ liệu
  if (articles.length > 0) {
    await runGroup(
      `Trang ${pageNumber} - Dữ liệu bài viết`,
      result,
      () => {
        checkArticles(
          articles,
          config,
          pageNumber,
          result
        );
      }
    );

    // Bước 4: Kiểm tra thời gian đăng
    if (config.checkDate) {
      await runGroup(
        `Trang ${pageNumber} - Thời gian đăng`,
        result,
        () => {
          checkArticleDates(
            articles,
            config,
            pageNumber,
            currentTime,
            result
          );
        }
      );
    }

  } else {
    blocked(
      `Trang ${pageNumber} - Dữ liệu bài viết`,
      'Không có danh sách bài viết',
      result
    );

    if (config.checkDate) {
      blocked(
        `Trang ${pageNumber} - Thời gian đăng`,
        'Không có danh sách bài viết',
        result
      );
    }
  }

  // Bước 5: Kiểm tra tiện ích
  await checkWidgets(
    page,
    config,
    pageNumber,
    result
  );

  result.checkedPages++;

  return articles.map(article => article.key);
}

// =====================================================
// 18. CÁC NÚT PHÂN TRANG
// =====================================================

function getNextButton(page: Page) {
  return page.getByRole('link', {
    name: 'Próximo',
    exact: true
  }).first();
}

function getPreviousButton(page: Page) {
  return page.getByRole('link', {
    name: 'Anterior',
    exact: true
  }).first();
}

async function isButtonAvailable(
  button: Locator
) {
  if (!(await button.isVisible())) {
    return false;
  }

  if (!(await button.isEnabled())) {
    return false;
  }

  const disabled = await button.getAttribute(
    'aria-disabled'
  );

  const className = await button.getAttribute(
    'class'
  );

  const parentClass = await button.evaluate(
    element =>
      element.parentElement?.className ?? ''
  );

  return (
    disabled !== 'true' &&
    !/\bdisabled\b/i.test(className ?? '') &&
    !/\bdisabled\b/i.test(parentClass)
  );
}

// =====================================================
// 19. KIỂM TRA PHÂN TRANG
// =====================================================

async function checkPagination(
  page: Page,
  config: SourceConfig,
  currentTime: number,
  result: TestResult
) {
  const nextButton = getNextButton(page);
  const previousButton = getPreviousButton(page);

  const allKeys = new Set<string>();

  let firstPageKeys: string[] = [];
  let previousPageKeys: string[] = [];

  let currentPage = 1;

  for (
    let pageNumber = 1;
    pageNumber <= config.maxPages;
    pageNumber++
  ) {

    // -----------------------------------------------
    // CHUYỂN SANG TRANG TIẾP THEO
    // -----------------------------------------------

    if (pageNumber > 1) {
      let moved = false;

      await runGroup(
        `Chuyển sang trang ${pageNumber}`,
        result,
        async () => {
          const available =
            await isButtonAvailable(nextButton);

          if (!check(
            available,
            `Trang ${pageNumber - 1}: Không thao tác được Próximo`,
            result
          )) {
            return;
          }

          await clickNavigation(
            page,
            nextButton
          );

          await expect(page).toHaveURL(
            new RegExp(
              `[?&]page-number=${pageNumber}(?:&|$)`
            )
          );

          currentPage = pageNumber;
          moved = true;

          console.log(`URL: ${page.url()}`);
        }
      );

      if (!moved) {
        blocked(
          `Kiểm tra trang ${pageNumber}`,
          'Không thể chuyển trang',
          result
        );

        break;
      }
    }

    // -----------------------------------------------
    // KIỂM TRA DỮ LIỆU TRANG HIỆN TẠI
    // -----------------------------------------------

    const keys = await checkSourcePage(
      page,
      config,
      pageNumber,
      currentTime,
      result
    );

    await runGroup(
      `Trang ${pageNumber} - Phân trang`,
      result,
      async () => {
        if (pageNumber === 1) {
          firstPageKeys = keys;

          check(
            !(await isButtonAvailable(previousButton)),
            'Trang 1 vẫn cho phép quay lại',
            result
          );

        } else {
          if (
            keys.length > 0 &&
            previousPageKeys.length > 0
          ) {
            // Dữ liệu phải thay đổi khi chuyển trang
            check(
              JSON.stringify(keys) !==
              JSON.stringify(previousPageKeys),
              `Trang ${pageNumber}: Dữ liệu không thay đổi`,
              result
            );

            // Không trùng bài với các trang trước
            const duplicates = [
              ...new Set(
                keys.filter(key => allKeys.has(key))
              )
            ];

            result.duplicateArticles +=
              duplicates.length;

            check(
              duplicates.length === 0,
              `Trang ${pageNumber}: Có ${duplicates.length} bài trùng với trang trước`,
              result
            );

            if (duplicates.length > 0) {
              console.log(
                'Danh sách bài trùng:',
                duplicates
              );
            }

          } else {
            blocked(
              `Trang ${pageNumber} - So sánh dữ liệu`,
              'Không đủ dữ liệu bài viết',
              result
            );
          }

          // Kiểm tra nút Anterior
          check(
            await isButtonAvailable(previousButton),
            `Trang ${pageNumber}: Không thao tác được Anterior`,
            result
          );
        }

        // Kiểm tra trạng thái Próximo tại trang 2
        if (pageNumber === 2) {
          check(
            await isButtonAvailable(nextButton) ===
            config.expectNextOnPage2,
            'Trang 2: Trạng thái Próximo không đúng cấu hình',
            result
          );
        }

        // Nguồn chỉ có một trang
        if (config.maxPages === 1) {
          check(
            !(await isButtonAvailable(nextButton)),
            'Nguồn chỉ có một trang nhưng vẫn cho phép đi tiếp',
            result
          );
        }
      }
    );

    previousPageKeys = keys;

    for (const key of keys) {
      allKeys.add(key);
    }
  }

  // -----------------------------------------------
  // QUAY LẠI TRANG 1
  // -----------------------------------------------

  while (currentPage > 1) {
    const expectedPage = currentPage - 1;

    let moved = false;

    await runGroup(
      `Quay lại trang ${expectedPage}`,
      result,
      async () => {
        const available =
          await isButtonAvailable(previousButton);

        if (!check(
          available,
          `Trang ${currentPage}: Không thao tác được Anterior`,
          result
        )) {
          return;
        }

        await clickNavigation(
          page,
          previousButton
        );

        await expect.poll(
          () => {
            const url = new URL(page.url());

            return url.searchParams.get(
              'page-number'
            ) ?? '1';
          },
          {
            message: `Không quay lại được trang ${expectedPage}`,
            timeout: 10000
          }
        ).toBe(String(expectedPage));

        currentPage = expectedPage;
        moved = true;
      }
    );

    if (!moved) {
      break;
    }
  }

  // -----------------------------------------------
  // KIỂM TRA DỮ LIỆU SAU KHI QUAY LẠI
  // Không kiểm tra lại hình ảnh và tiện ích
  // -----------------------------------------------

  if (
    currentPage === 1 &&
    result.checkedPages > 1
  ) {
    await runGroup(
      'Kiểm tra dữ liệu sau khi quay lại trang 1',
      result,
      async () => {
        const returnedArticles = await getArticles(
          page,
          config,
          1,
          result,
          false
        );

        const returnedKeys =
          returnedArticles.map(
            article => article.key
          );

        if (
          returnedKeys.length > 0 &&
          firstPageKeys.length > 0
        ) {
          check(
            JSON.stringify(returnedKeys) ===
            JSON.stringify(firstPageKeys),
            'Dữ liệu trang 1 không khớp ban đầu',
            result
          );

        } else {
          blocked(
            'So sánh dữ liệu trang 1',
            'Không đủ dữ liệu bài viết',
            result
          );
        }

        check(
          !(await isButtonAvailable(previousButton)),
          'Trang 1 vẫn cho phép quay lại',
          result
        );

        check(
          await isButtonAvailable(nextButton),
          'Thiếu nút Próximo sau khi quay lại trang 1',
          result
        );
      }
    );
  }

  console.log('\n===== TỔNG KẾT PHÂN TRANG =====');

  console.log(
    `Số trang đã kiểm tra: ${result.checkedPages}/${config.maxPages}`
  );

  console.log(
    `Số bài viết trùng: ${result.duplicateArticles}`
  );
}

// =====================================================
// 20. BÁO CÁO TỔNG KẾT
// =====================================================

function printSummary(
  testId: string,
  config: SourceConfig,
  result: TestResult,
  startTime: number
) {
  printHeader(
    `${testId} - TỔNG KẾT ${config.name.toUpperCase()}`
  );

  console.log('\n===== KẾT QUẢ TỪNG NHÓM =====');

  for (const group of result.groups) {
    console.log(
      `[${group.status}] ${group.name}`
    );
  }

  const passedGroups = result.groups.filter(
    group => group.status === 'PASS'
  ).length;

  const failedGroups = result.groups.filter(
    group => group.status === 'FAIL'
  ).length;

  const blockedGroups = result.groups.filter(
    group => group.status === 'BLOCKED'
  ).length;

  console.log('\n===== THỐNG KÊ KIỂM TRA =====');

  console.log(`Nguồn tin: ${config.name}`);

  console.log(
    `Số trang đã kiểm tra: ${result.checkedPages}/${config.maxPages}`
  );

  console.log(`Nhóm PASS: ${passedGroups}`);
  console.log(`Nhóm FAIL: ${failedGroups}`);
  console.log(`Nhóm BLOCKED: ${blockedGroups}`);

  console.log(
    `Tổng số bài viết: ${result.totalArticles}`
  );

  console.log(
    `Bài viết trong hạn: ${result.validArticles}`
  );

  console.log(
    `Bài viết quá hạn: ${result.oldArticles}`
  );

  console.log(
    `Ngày đăng không hợp lệ: ${result.invalidDates}`
  );

  console.log(
    `Ngày đăng tương lai: ${result.futureDates}`
  );

  console.log(
    `Bài viết trùng: ${result.duplicateArticles}`
  );

  console.log(
    `Lỗi kiểm tra dữ liệu: ${result.errors.length}`
  );

  console.log(
    `Lỗi kỹ thuật: ${result.technicalErrors.length}`
  );

  console.log(
    `Tổng số lỗi: ${totalErrors(result)}`
  );

  console.log(
    `Tổng số cảnh báo: ${result.warnings.length}`
  );

  console.log(
    `Thời gian chạy: ${(
      (Date.now() - startTime) / 1000
    ).toFixed(2)} giây`
  );

  // Danh sách lỗi kiểm tra dữ liệu
  if (result.errors.length > 0) {
    console.log('\n===== LỖI KIỂM TRA DỮ LIỆU =====');

    result.errors.forEach((error, index) => {
      console.log(`${index + 1}. ${error}`);
    });
  }

  // Danh sách lỗi kỹ thuật
  if (result.technicalErrors.length > 0) {
    console.log('\n===== LỖI KỸ THUẬT =====');

    result.technicalErrors.forEach((error, index) => {
      console.log(`${index + 1}. ${error}`);
    });
  }

  // Danh sách cảnh báo
  if (result.warnings.length > 0) {
    console.log('\n===== CẢNH BÁO =====');

    result.warnings.forEach((item, index) => {
      console.log(`${index + 1}. ${item}`);
    });
  }

  const passed =
    totalErrors(result) === 0 &&
    result.checkedPages === config.maxPages &&
    blockedGroups === 0;

  console.log('\n========================================');

  console.log(
    `${testId} - KẾT QUẢ: ${passed ? 'PASS' : 'FAIL'}`
  );

  console.log('========================================');
}

// =====================================================
// 21. TỰ ĐỘNG TẠO 16 TEST CASE
// TC03 ĐẾN TC18
// =====================================================

for (const [index, config] of sources.entries()) {
  const testId =
    `TC${String(index + 3).padStart(2, '0')}`;

  test(
    `${testId} - Kiểm tra nguồn tin ${config.name}`,
    async ({ page }) => {
      const startTime = Date.now();

      const result: TestResult = {
        errors: [],
        technicalErrors: [],
        warnings: [],
        groups: [],
        totalArticles: 0,
        validArticles: 0,
        oldArticles: 0,
        invalidDates: 0,
        futureDates: 0,
        duplicateArticles: 0,
        checkedPages: 0
      };

      monitorWebsite(page, result);

      printHeader(
        `${testId} - KIỂM TRA ${config.name.toUpperCase()}`
      );

      let opened = false;

      try {
        // Bước 1: Truy cập nguồn tin
        await runGroup(
          'Truy cập nguồn tin',
          result,
          async () => {
            await openSource(page, config);

            opened = true;
          }
        );

        // Bước 2: Kiểm tra dữ liệu và phân trang
        if (opened) {
          await checkPagination(
            page,
            config,
            Date.now(),
            result
          );

        } else {
          blocked(
            'Kiểm tra dữ liệu và phân trang',
            'Không truy cập được nguồn tin',
            result
          );
        }

      } catch (error) {
        const message =
          error instanceof Error
            ? error.message
            : String(error);

        if (!result.technicalErrors.includes(message)) {
          result.technicalErrors.push(message);
        }

        console.error(
          `[TECHNICAL ERROR] ${message}`
        );

      } finally {
        // Không tạo thêm lỗi thiếu trang nếu đã có
        // lỗi truy cập hoặc chuyển trang trước đó
        if (
          result.checkedPages !== config.maxPages &&
          totalErrors(result) === 0
        ) {
          check(
            false,
            `Chưa kiểm tra đủ số trang: ${result.checkedPages}/${config.maxPages}`,
            result
          );
        }

        printSummary(
          testId,
          config,
          result,
          startTime
        );
      }

      // Tổng hợp lỗi cuối test
      const allErrors = [
        ...result.errors,
        ...result.technicalErrors
      ];

      const blockedGroups = result.groups.filter(
        group => group.status === 'BLOCKED'
      );

      if (
        allErrors.length === 0 &&
        blockedGroups.length > 0
      ) {
        allErrors.push(
          `Có ${blockedGroups.length} nhóm chưa thể kiểm tra`
        );
      }

      expect(
        allErrors,
        `${config.name} có ${allErrors.length} lỗi:\n${allErrors.join('\n')}`
      ).toHaveLength(0);
    }
  );
}

// =====================================================
// KẾT THÚC FILE 03
// =====================================================