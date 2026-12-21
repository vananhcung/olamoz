import {
  test,
  expect,
  type Page,
  type Locator,
  type Response,
  type Request
} from '@playwright/test';

// =====================================================
// 1. CẤU HÌNH CHUNG
// =====================================================

const BASE_URL = 'http://olamoz.co.mz/';

const PHONE = '873297810';
const OTP = '546221';

const ARTICLE_SELECTOR =
  '.row.highlight article:visible, .row.post-list article:visible';

const INVALID_DATA = /\b(null|undefined|NaN)\b/i;

const DATE_PATTERN =
  /(?:\d{1,2}:\d{2}\s+\d{1,2}\/\d{1,2}\/\d{4}|\d{1,2}\/\d{1,2}\/\d{4}\s+\d{1,2}:\d{2})/;

const HOME_URL =
  /^https?:\/\/(?:www\.)?olamoz\.co\.mz\/(?:;jsessionid=[^/?#;]+\/?)?(?:[?#].*)?$/i;

test.describe.configure({
  retries: 0
});

// Thời gian tối đa: 5 phút
test.setTimeout(300000);

// Đảm bảo bắt đầu bằng phiên chưa đăng nhập
test.use({
  storageState: {
    cookies: [],
    origins: []
  }
});

// =====================================================
// 2. KIỂU DỮ LIỆU
// =====================================================

interface Article {
  id: string;
  title: string;
  url: string;
  link: Locator;
}

interface StepResult {
  name: string;
  status: 'PASS' | 'FAIL' | 'BLOCKED';
  errors: number;
  duration: number;
}

interface TestResult {
  errors: string[];
  warnings: string[];
  steps: StepResult[];
  loginCount: number;
  otpCount: number;
  relatedCount: number;
  relatedValid: number;
  relatedInvalid: number;
  imageCount: number;
  imageFailed: number;
}

// =====================================================
// 3. HÀM HỖ TRỢ
// =====================================================

function normalize(text: string) {
  return text.replace(/\s+/g, ' ').trim();
}

// Ẩn thông tin nhạy cảm trong log
function cleanLog(text: string) {

  let value = text.replace(
    /;jsessionid=[^/?;#\s]+/gi,
    ''
  );

  if (PHONE) {
    value = value.split(PHONE).join('[PHONE]');
  }

  if (OTP) {
    value = value.split(OTP).join('[OTP]');
  }

  return value;
}

function printHeader(title: string) {

  console.log('\n========================================');
  console.log(title);
  console.log('========================================');

}

function validText(text: string) {

  return (
    text.trim().length > 0 &&
    !INVALID_DATA.test(text)
  );

}

function validUrl(value: string) {

  try {

    if (!validText(value) || value.startsWith('#')) {
      return false;
    }

    const url = new URL(value, BASE_URL);

    return ['http:', 'https:'].includes(url.protocol);

  } catch {

    return false;

  }

}

function getArticleId(value: string) {

  try {

    return new URL(value, BASE_URL)
      .pathname.match(/\/news\/(\d+)/)?.[1] || '';

  } catch {

    return '';

  }

}

// Ghi nhận lỗi
function check(
  condition: boolean,
  message: string,
  result: TestResult
) {

  const detail = cleanLog(message);

  if (!condition) {

    result.errors.push(detail);

    console.error(`[FAIL] ${detail}`);

  }

  return condition;

}

// Ghi nhận cảnh báo
function warning(
  message: string,
  result: TestResult
) {

  const detail = cleanLog(message);

  if (!result.warnings.includes(detail)) {

    result.warnings.push(detail);

    console.warn(`[WARNING] ${detail}`);

  }

}

// Kiểm tra phần tử hiển thị
async function visible(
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

// Đọc nội dung phần tử
async function readText(locator: Locator) {

  return normalize(

    await locator.innerText({
      timeout: 5000
    }).catch(() => '')

  );

}

// =====================================================
// 4. XỬ LÝ PASS / FAIL / BLOCKED
// =====================================================

async function runStep(
  name: string,
  result: TestResult,
  action: () => Promise<void>,
  canRun = true,
  blockedReason = 'Bước trước chưa thành công'
): Promise<boolean> {

  if (!canRun) {

    result.steps.push({
      name,
      status: 'BLOCKED',
      errors: 0,
      duration: 0
    });

    console.log(
      `[BLOCKED] ${name}: ${blockedReason}`
    );

    return false;

  }

  printHeader(name);

  const start = Date.now();
  const before = result.errors.length;

  try {

    await test.step(name, action);

  } catch (error) {

    const message =
      error instanceof Error
        ? error.message
        : String(error);

    check(
      false,
      `${name}: ${message}`,
      result
    );

  }

  const errors = result.errors.length - before;

  const duration = (Date.now() - start) / 1000;

  const status = errors === 0
    ? 'PASS'
    : 'FAIL';

  result.steps.push({
    name,
    status,
    errors,
    duration
  });

  console.log(
    `[${status}] ${name} | ${errors} lỗi | ` +
    `${duration.toFixed(2)} giây`
  );

  return status === 'PASS';

}

// =====================================================
// 5. THEO DÕI LỖI WEBSITE
// =====================================================

function monitorWebsite(
  page: Page,
  result: TestResult
) {

  // Theo dõi lỗi JavaScript
  page.on('pageerror', error => {

    warning(
      `JavaScript: ${error.message}`,
      result
    );

  });

  // Theo dõi request thất bại
  page.on('requestfailed', request => {

    warning(
      `Request lỗi: ${request.url()} - ` +
      `${request.failure()?.errorText}`,
      result
    );

  });

  // Theo dõi HTTP lỗi
  page.on('response', response => {

    const type = response.request().resourceType();

    if (
      ['document', 'xhr', 'fetch'].includes(type) &&
      response.status() >= 400
    ) {

      warning(
        `HTTP ${response.status()}: ${response.url()}`,
        result
      );

    }

  });

}

// =====================================================
// 6. LOCATOR DÙNG CHUNG
// =====================================================

function phoneInput(page: Page) {

  return page.getByRole('textbox', {
    name: 'Digite seu número de telefone'
  });

}

function sendOTPButton(page: Page) {

  return page.getByRole('button', {
    name: 'Enviar OTP',
    exact: true
  }).filter({
    visible: true
  });

}

function otpInputs(page: Page) {

  return page.locator(
    'input[maxlength="1"]:visible'
  );

}

function articleHeading(
  page: Page,
  title: string
) {

  return page.getByRole('heading', {
    name: title,
    exact: true
  }).first();

}

function originalLink(page: Page) {

  return page.getByRole('link', {
    name: /Ligação original:/i
  }).first();

}

function relatedHeading(page: Page) {

  return page.getByText('Relacionadas', {
    exact: true
  }).first();

}

function relatedItems(page: Page) {

  return page.locator('.col-12.item:visible');

}

function followButton(page: Page) {

  return page.getByText(
    /^(Não seguir|Seguir)$/i
  ).first();

}

// =====================================================
// 7. TỰ ĐỘNG CHỌN BÀI BÁO
// =====================================================

async function getArticle(
  container: Page | Locator
): Promise<Article | undefined> {

  const links = container.locator(
    'a[href*="/news/"]:visible'
  );

  const data = await links.evaluateAll(elements =>

    elements.map(element => ({
      title: (element as HTMLElement).innerText,
      href: element.getAttribute('href') || ''
    }))

  );

  for (let i = 0; i < data.length; i++) {

    const title = normalize(data[i].title);
    const href = data[i].href;
    const id = getArticleId(href);

    if (
      validText(title) &&
      validUrl(href) &&
      id
    ) {

      return {
        id,
        title,
        url: new URL(href, BASE_URL).href,
        link: links.nth(i)
      };

    }

  }

  return undefined;

}

// Chọn bài báo hợp lệ trên Home
async function getHomeArticle(
  page: Page
): Promise<Article> {

  const articles = page.locator(ARTICLE_SELECTOR);

  await expect(
    articles.first(),
    'Không hiển thị danh sách bài báo trên Home'
  ).toBeVisible({
    timeout: 15000
  });

  const total = await articles.count();

  console.log(`Tổng số bài báo trên Home: ${total}`);

  for (let i = 0; i < total; i++) {

    const article = await getArticle(
      articles.nth(i)
    );

    if (article) {

      console.log(`ID: ${article.id}`);
      console.log(`Tiêu đề: ${article.title}`);
      console.log(`URL: /news/${article.id}`);

      return article;

    }

  }

  throw new Error(
    'Không tìm thấy bài báo hợp lệ trên Home'
  );

}

// =====================================================
// 8. GHI LOG CHẨN ĐOÁN ĐĂNG NHẬP
// =====================================================

async function logLoginState(page: Page) {

  const messages = await page.locator(
    '.alert:visible, ' +
    '.invalid-feedback:visible, ' +
    '[role="alert"]:visible'
  ).allInnerTexts().catch(() => []);

  const phoneVisible = await phoneInput(page)
    .isVisible()
    .catch(() => false);

  const otpCount = await otpInputs(page)
    .count()
    .catch(() => 0);

  const totalOTP = await page.locator(
    'input[maxlength="1"]'
  ).count().catch(() => 0);

  const sendButtonVisible = await sendOTPButton(page)
    .isVisible()
    .catch(() => false);

  const articleCount = await page.locator(
    ARTICLE_SELECTOR
  ).count().catch(() => 0);

  console.log('\n===== CHẨN ĐOÁN ĐĂNG NHẬP =====');

  console.log(
    `URL hiện tại: ${cleanLog(page.url())}`
  );

  console.log(
    `Đang ở Home: ${HOME_URL.test(page.url())}`
  );

  console.log(
    `Ô số điện thoại hiển thị: ${phoneVisible}`
  );

  console.log(
    `Nút Enviar OTP hiển thị: ${sendButtonVisible}`
  );

  console.log(
    `Số ô OTP hiển thị: ${otpCount}/6`
  );

  console.log(
    `Tổng số ô OTP trong DOM: ${totalOTP}`
  );

  console.log(
    `Số bài báo hiển thị: ${articleCount}`
  );

  console.log(
    'Thông báo hệ thống:',
    cleanLog(messages.join(' | ')) || 'Không tìm thấy'
  );

  console.log('================================');

}

// =====================================================
// 9. ĐĂNG NHẬP BẰNG SỐ ĐIỆN THOẠI VÀ OTP
// =====================================================

async function loginByOTP(
  page: Page,
  result: TestResult
) {

  // -----------------------------------------------
  // 9.1. Kiểm tra dữ liệu kiểm thử
  // -----------------------------------------------

  if (!/^\d+$/.test(PHONE)) {

    throw new Error(
      'Số điện thoại kiểm thử không hợp lệ'
    );

  }

  if (!/^\d{6}$/.test(OTP)) {

    throw new Error(
      'OTP phải gồm đúng 6 chữ số'
    );

  }

  const phone = phoneInput(page);

  const sendOTP = sendOTPButton(page);

  const inputs = otpInputs(page);

  // -----------------------------------------------
  // 9.2. Chờ màn hình đăng nhập tải hoàn tất
  // -----------------------------------------------

  await page.waitForLoadState('load', {
    timeout: 30000
  });

  await page.waitForFunction(
    () => typeof (window as any).jQuery === 'function',
    undefined,
    {
      timeout: 30000
    }
  );

  await expect(
    phone,
    'Không hiển thị ô nhập số điện thoại'
  ).toBeVisible({
    timeout: 30000
  });

  await expect(
    phone,
    'Không thể nhập số điện thoại'
  ).toBeEditable({
    timeout: 15000
  });

  console.log(
    '[PASS] Màn hình đăng nhập đã tải hoàn tất'
  );

  // -----------------------------------------------
  // 9.3. Nhập số điện thoại
  // -----------------------------------------------

  await phone.click();

  await phone.fill(PHONE);

  await expect(
    phone,
    'Số điện thoại nhập vào không đúng'
  ).toHaveValue(PHONE);

  console.log('[PASS] Nhập số điện thoại');

  // -----------------------------------------------
  // 9.4. Kiểm tra nút Enviar OTP
  // -----------------------------------------------

  await expect(sendOTP).toHaveCount(1, {
    timeout: 15000
  });

  await expect(
    sendOTP,
    'Không hiển thị nút Enviar OTP'
  ).toBeVisible({
    timeout: 15000
  });

  await expect(
    sendOTP,
    'Nút Enviar OTP không khả dụng'
  ).toBeEnabled({
    timeout: 15000
  });

  console.log('[PASS] Nút Enviar OTP khả dụng');

  // -----------------------------------------------
  // 9.5. Theo dõi request và response OTP
  // -----------------------------------------------

  const requests: string[] = [];

  const responses: string[] = [];

  const onRequest = (request: Request) => {

    if (
      request.method() === 'POST' ||
      ['xhr', 'fetch'].includes(request.resourceType())
    ) {

      const pathname = new URL(
        request.url()
      ).pathname;

      const message = cleanLog(
        `${request.method()} ${pathname}`
      );

      requests.push(message);

      console.log(`[REQUEST] ${message}`);

    }

  };

  const onResponse = (response: Response) => {

    const request = response.request();

    if (
      request.method() === 'POST' ||
      ['xhr', 'fetch'].includes(request.resourceType())
    ) {

      const pathname = new URL(
        response.url()
      ).pathname;

      const message = cleanLog(
        `HTTP ${response.status()} ${pathname}`
      );

      responses.push(message);

      console.log(`[RESPONSE] ${message}`);

    }

  };

  page.on('request', onRequest);

  page.on('response', onResponse);

  try {

    // ---------------------------------------------
    // 9.6. Gửi OTP duy nhất một lần
    // ---------------------------------------------

    console.log('[INFO] Bắt đầu gửi OTP');

// Chờ máy chủ phản hồi sau khi nhấn gửi OTP
const [sendOTPResponse] = await Promise.all([

  page.waitForResponse(
    response =>
      new URL(response.url()).pathname === '/send-otp',
    {
      timeout: 30000
    }
  ),

  sendOTP.click({
    timeout: 15000
  }).then(() => {
    result.otpCount++;
  })

]);

// Chờ phản hồi hoàn tất
await sendOTPResponse.finished();

// Kiểm tra phản hồi từ máy chủ
if (!sendOTPResponse.ok()) {

  throw new Error(
    `Gửi OTP thất bại: HTTP ${sendOTPResponse.status()}`
  );

}

console.log('[PASS] Đã nhấn nút Enviar OTP');

console.log(
  `[PASS] Máy chủ phản hồi HTTP ${sendOTPResponse.status()}`
);

console.log('[INFO] Bắt đầu kiểm tra màn hình OTP');

    // ---------------------------------------------
    // 9.7. Chờ hiển thị đầy đủ 6 ô OTP
    // ---------------------------------------------

    console.log('[INFO] Đang chờ hiển thị 6 ô OTP');

    await expect(
      inputs,
      'Không hiển thị đầy đủ 6 ô nhập OTP'
    ).toHaveCount(6, {
      timeout: 60000
    });

    console.log(
      '[PASS] Hiển thị đầy đủ 6 ô nhập OTP'
    );

    // ---------------------------------------------
    // 9.8. Nhập lần lượt 6 chữ số OTP
    // ---------------------------------------------

    for (let i = 0; i < OTP.length; i++) {

      const input = inputs.nth(i);

      await expect(
        input,
        `Không hiển thị ô OTP thứ ${i + 1}`
      ).toBeVisible({
        timeout: 10000
      });

      await expect(
        input,
        `Không thể nhập ô OTP thứ ${i + 1}`
      ).toBeEditable({
        timeout: 10000
      });

      await input.click();

      await input.fill('');

      await input.pressSequentially(
        OTP[i],
        {
          delay: 150
        }
      );

      // Không kiểm tra lại ô cuối vì hệ thống
      // có thể tự động chuyển về Home
      if (i < OTP.length - 1) {

        if (await input.inputValue() !== OTP[i]) {

          throw new Error(
            `Nhập OTP không thành công tại ô ${i + 1}`
          );

        }

      }

      console.log(
        `[PASS] Đã nhập ô OTP thứ ${i + 1}`
      );

    }

    console.log('[PASS] Đã nhập đầy đủ 6 chữ số OTP');

    // =============================================
    // 9.9. KIỂM TRA TỰ ĐỘNG QUAY VỀ HOME
    // =============================================

    console.log(
      '[INFO] Đang chờ hệ thống xác thực OTP'
    );

    console.log(
      '[INFO] Đang chờ tự động quay về Home'
    );

    try {

      await expect(
        page,
        'Không tự động quay về Home sau khi nhập OTP'
      ).toHaveURL(
        HOME_URL,
        {
          timeout: 60000
        }
      );

    } catch {

      throw new Error(
        'Sau khi nhập đủ 6 chữ số OTP và chờ 60 giây, ' +
        'hệ thống chưa tự động quay về Home. ' +
        `URL hiện tại: ${cleanLog(page.url())}`
      );

    }

    console.log(
      '[PASS] Hệ thống tự động quay về Home'
    );

    console.log(
      `URL sau đăng nhập: ${cleanLog(page.url())}`
    );

    // ---------------------------------------------
    // 9.10. Kiểm tra màn hình nhập số điện thoại
    // ---------------------------------------------

    await expect(
      phone,
      'Đã quay về Home nhưng vẫn hiển thị ô nhập số điện thoại'
    ).toBeHidden({
      timeout: 15000
    });

    console.log(
      '[PASS] Không còn màn hình nhập số điện thoại'
    );

    // ---------------------------------------------
    // 9.11. Kiểm tra màn hình OTP
    // ---------------------------------------------

    await expect(
      inputs,
      'Đã quay về Home nhưng vẫn hiển thị ô nhập OTP'
    ).toHaveCount(0, {
      timeout: 15000
    });

    console.log(
      '[PASS] Không còn màn hình nhập OTP'
    );

    // ---------------------------------------------
    // 9.12. Kiểm tra danh sách bài báo
    // ---------------------------------------------

    await expect(
      page.locator(ARTICLE_SELECTOR).first(),
      'Đã quay về Home nhưng không hiển thị danh sách bài báo'
    ).toBeVisible({
      timeout: 15000
    });

    console.log(
      '[PASS] Hiển thị danh sách bài báo trên Home'
    );

    // ---------------------------------------------
    // 9.13. Kiểm tra trạng thái tài khoản
    // ---------------------------------------------

    const profile = page.locator(
      '#profile-dropdown'
    );

    await expect(
      profile,
      'Không hiển thị biểu tượng tài khoản sau đăng nhập'
    ).toBeVisible({
      timeout: 15000
    });

    // Mở menu tài khoản để kiểm tra trạng thái
    await profile.click();

    const loginLink = page.getByRole('link', {
      name: 'Entrar',
      exact: true
    });

    await expect(
      loginLink,
      'Sau khi nhập OTP, tài khoản vẫn hiển thị chức năng Entrar'
    ).toBeHidden({
      timeout: 15000
    });

    console.log(
      '[PASS] Tài khoản không còn hiển thị Entrar'
    );

    // Đóng menu tài khoản nếu đang mở
    if (
      await profile.getAttribute('aria-expanded') === 'true'
    ) {

      await profile.click();

    }

    // ---------------------------------------------
    // 9.14. Xác nhận đăng nhập thành công
    // ---------------------------------------------

    result.loginCount++;

    console.log('[PASS] Đăng nhập thành công');

  } catch (error) {

    console.error(
      '[FAIL] Phát sinh lỗi trong quá trình xác thực OTP'
    );

    await logLoginState(page);

    console.log(
      `Số request ghi nhận: ${requests.length}`
    );

    console.log(
      `Số response ghi nhận: ${responses.length}`
    );

    throw error;

  } finally {

    page.off('request', onRequest);

    page.off('response', onResponse);

  }

}

// =====================================================
// 10. KIỂM TRA MỞ ĐÚNG BÀI BÁO
// =====================================================

async function verifyArticle(
  page: Page,
  article: Article
) {

  // Kiểm tra ID bài báo
  await expect.poll(
    () => getArticleId(page.url()),
    {
      timeout: 15000,
      message: 'Không mở đúng ID bài báo'
    }
  ).toBe(article.id);

  // Kiểm tra tiêu đề
  await expect(
    articleHeading(page, article.title),
    'Không hiển thị đúng tiêu đề bài báo'
  ).toBeVisible({
    timeout: 15000
  });

  // Kiểm tra không yêu cầu đăng nhập lại
  await expect(
    phoneInput(page),
    'Hệ thống yêu cầu đăng nhập lại khi mở bài báo'
  ).toBeHidden({
    timeout: 15000
  });

  await expect(
    otpInputs(page),
    'Hệ thống yêu cầu nhập lại OTP khi mở bài báo'
  ).toHaveCount(0, {
    timeout: 15000
  });

  console.log('[PASS] Mở đúng bài báo');

  console.log('[PASS] Không yêu cầu đăng nhập lại');

  console.log(`Tiêu đề: ${article.title}`);

}

// =====================================================
// 11. XÁC ĐỊNH VÙNG NỘI DUNG CHI TIẾT
// =====================================================

async function getDetailContent(
  page: Page,
  article: Article
): Promise<Locator> {

  const heading = articleHeading(
    page,
    article.title
  );

  const candidates = [

    page.locator('article:visible')
      .filter({
        has: heading
      })
      .filter({
        has: page.locator('figure')
      })
      .first(),

    heading.locator(
      'xpath=ancestor::div[' +
      './/figure and contains(., "Ligação original:")' +
      '][1]'
    ),

    heading.locator(
      'xpath=ancestor::div[.//figure][1]'
    )

  ];

  for (const candidate of candidates) {

    if (
      await candidate.count() > 0 &&
      await candidate.isVisible()
    ) {

      return candidate;

    }

  }

  throw new Error(
    'Không xác định được vùng nội dung chi tiết bài báo'
  );

}

// =====================================================
// 12. KIỂM TRA NGÀY GIỜ ĐĂNG
// =====================================================

function validPublishedDate(text: string) {

  const dateMatch = text.match(
    /(\d{1,2})\/(\d{1,2})\/(\d{4})/
  );

  const timeMatch = text.match(
    /(\d{1,2}):(\d{2})/
  );

  if (!dateMatch || !timeMatch) {

    return false;

  }

  const day = Number(dateMatch[1]);
  const month = Number(dateMatch[2]);
  const year = Number(dateMatch[3]);

  const hour = Number(timeMatch[1]);
  const minute = Number(timeMatch[2]);

  const date = new Date(

    Date.UTC(
      year,
      month - 1,
      day,
      hour,
      minute
    )

  );

  // Kiểm tra ngày tháng và giờ hợp lệ
  const valid =

    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day &&
    date.getUTCHours() === hour &&
    date.getUTCMinutes() === minute;

  if (!valid) {

    return false;

  }

  // Mozambique sử dụng UTC+2
  const publishedTime =
    date.getTime() - 2 * 60 * 60 * 1000;

  // Ngày đăng không nằm trong tương lai
  return publishedTime <= Date.now();

}

// =====================================================
// 13. KIỂM TRA HÌNH ẢNH
// =====================================================

async function checkImages(
  images: Locator,
  label: string,
  result: TestResult
) {

  const total = await images.count();

  result.imageCount += total;

  if (!check(
    total > 0,
    `${label}: Không có hình ảnh`,
    result
  )) {

    return;

  }

  for (let i = 0; i < total; i++) {

    const image = images.nth(i);

    let loaded = false;

    try {

      // Cuộn đến ảnh để kích hoạt lazy loading
      await image.scrollIntoViewIfNeeded({
        timeout: 5000
      });

      await expect.poll(
        () => image.evaluate(element => {

          const img = element as HTMLImageElement;

          return (

            img.complete &&
            img.naturalWidth > 0 &&
            img.naturalHeight > 0

          );

        }),
        {
          timeout: 5000
        }
      ).toBe(true);

      loaded = true;

    } catch {

      loaded = false;

    }

    if (!loaded) {

      result.imageFailed++;

      const src = await image.getAttribute(
        'src',
        {
          timeout: 1000
        }
      ).catch(() => '');

      check(
        false,
        `${label}: Ảnh ${i + 1} không tải được - ${src}`,
        result
      );

    }

  }

}

// =====================================================
// 14. KIỂM TRA GIAO DIỆN CHI TIẾT
// =====================================================

async function checkDetailInterface(
  page: Page,
  content: Locator,
  result: TestResult
) {

  const sections = [

    {
      name: 'Thông tin nguồn và ngày giờ đăng',
      locator: content.getByText(
        DATE_PATTERN
      ).first()
    },

    {
      name: 'Nút theo dõi nguồn tin',
      locator: followButton(page)
    },

    {
      name: 'Hình ảnh bài báo',
      locator: content.locator(
        'figure img:visible'
      ).first()
    },

    {
      name: 'Nội dung bài báo',
      locator: content.locator(
        'p:visible'
      ).first()
    },

    {
      name: 'Đường dẫn bài báo gốc',
      locator: originalLink(page)
    },

    {
      name: 'Mục Relacionadas',
      locator: relatedHeading(page)
    },

    {
      name: 'Danh sách bài báo liên quan',
      locator: relatedItems(page).first()
    }

  ];

  const checks = await Promise.all(

    sections.map(async section => ({

      name: section.name,

      visible: await visible(section.locator)

    }))

  );

  for (const item of checks) {

    check(
      item.visible,
      `Không hiển thị ${item.name}`,
      result
    );

  }

  console.log(

    'Thành phần hiển thị: ' +

    `${checks.filter(item => item.visible).length}` +

    `/${checks.length}`

  );

}

// =====================================================
// 15. KIỂM TRA DỮ LIỆU CHI TIẾT
// =====================================================

async function checkDetailData(
  page: Page,
  article: Article,
  content: Locator,
  result: TestResult
) {

  const data = await content.innerText();

  const lines = data
    .split('\n')
    .map(normalize)
    .filter(Boolean);

  // -----------------------------------------------
  // Kiểm tra dữ liệu bất thường
  // -----------------------------------------------

  check(
    validText(data),
    'Dữ liệu chi tiết rỗng hoặc chứa null/undefined/NaN',
    result
  );

  // -----------------------------------------------
  // Kiểm tra ngày giờ đăng
  // -----------------------------------------------

  const publishedDate =
    data.match(DATE_PATTERN)?.[0] || '';

  console.log(
    `Ngày giờ đăng: ${publishedDate || 'Không tìm thấy'}`
  );

  check(
    validPublishedDate(publishedDate),
    `Ngày giờ đăng không hợp lệ: ${publishedDate || 'Không tìm thấy ngày đăng'}`,
    result
  );

  // -----------------------------------------------
  // Kiểm tra tên nguồn tin
  // -----------------------------------------------

  const dateIndex = lines.findIndex(
    line => DATE_PATTERN.test(line)
  );

  let sourceName = '';

  if (dateIndex >= 0) {

    sourceName = normalize(

      lines[dateIndex]
        .replace(DATE_PATTERN, '')
        .replace(/Não seguir|Seguir/gi, '')

    );

    if (!sourceName && dateIndex > 0) {

      const previous = lines[dateIndex - 1];

      if (

        previous !== article.title &&

        !/^(Não seguir|Seguir)$/i.test(previous)

      ) {

        sourceName = previous;

      }

    }

  }

  console.log(
    `Nguồn tin: ${sourceName || 'Không tìm thấy'}`
  );

  check(
    validText(sourceName),
    'Tên nguồn tin không hợp lệ hoặc bị bỏ trống',
    result
  );

  // -----------------------------------------------
  // Kiểm tra nội dung bài báo
  // -----------------------------------------------

  const paragraphs = await content.locator(
    'p:visible'
  ).allInnerTexts();

  const bodyText = paragraphs

    .map(normalize)

    .filter(text =>

      text.length > 0 &&

      text !== article.title &&

      text !== publishedDate &&

      text !== sourceName &&

      !/^(Não seguir|Seguir)$/i.test(text) &&

      !/^Ligação original:/i.test(text)

    )

    .join('\n');

  check(
    validText(bodyText),
    'Nội dung bài báo rỗng hoặc không hợp lệ',
    result
  );

  console.log(
    `Độ dài nội dung: ${bodyText.length} ký tự`
  );

  // -----------------------------------------------
  // Kiểm tra trạng thái theo dõi nguồn tin
  // -----------------------------------------------

  const followText = await readText(
    followButton(page)
  );

  check(
    /^(Não seguir|Seguir)$/i.test(followText),
    'Trạng thái theo dõi nguồn tin không hợp lệ',
    result
  );

  console.log(
    `Trạng thái theo dõi: ${followText}`
  );

  // -----------------------------------------------
  // Kiểm tra hình ảnh bài báo
  // -----------------------------------------------

  await checkImages(

    content.locator('figure img:visible'),

    'Ảnh chi tiết bài báo',

    result

  );

}

// =====================================================
// 16. KIỂM TRA BÀI BÁO LIÊN QUAN
// =====================================================

async function checkRelatedArticles(
  page: Page,
  article: Article,
  result: TestResult
): Promise<Article | undefined> {

  const items = relatedItems(page);

  await visible(items.first());

  const total = await items.count();

  result.relatedCount = total;

  console.log(
    `Tổng số bài báo liên quan: ${total}`
  );

  if (!check(
    total > 0,
    'Không có bài báo liên quan',
    result
  )) {

    return undefined;

  }

  const articleIds = new Set<string>();

  let selected: Article | undefined;

  let fallback: Article | undefined;

  for (let i = 0; i < total; i++) {

    const item = items.nth(i);

    const label = `Bài liên quan ${i + 1}`;

    const before = result.errors.length;

    // ---------------------------------------------
    // Kiểm tra dữ liệu bài liên quan
    // ---------------------------------------------

    const text = await readText(item);

    const related = await getArticle(item);

    check(
      validText(text),
      `${label}: Dữ liệu rỗng hoặc không hợp lệ`,
      result
    );

    check(
      related !== undefined,
      `${label}: Thiếu tiêu đề hoặc URL hợp lệ`,
      result
    );

    // ---------------------------------------------
    // Kiểm tra bài báo trùng lặp
    // ---------------------------------------------

    let unique = false;

    if (related) {

      unique =

        !articleIds.has(related.id) &&

        related.id !== article.id;

      check(
        unique,
        `${label}: Bài báo bị trùng lặp`,
        result
      );

      articleIds.add(related.id);

      if (!fallback && unique) {

        fallback = related;

      }

    }

    // ---------------------------------------------
    // Kiểm tra ngày giờ đăng
    // ---------------------------------------------

    const publishedDate =
      text.match(DATE_PATTERN)?.[0] || '';

    check(
      validPublishedDate(publishedDate),
      `${label}: Ngày giờ đăng không hợp lệ - ${publishedDate || 'Không có ngày đăng'}`,
      result
    );

    // ---------------------------------------------
    // Kiểm tra thông tin bổ sung
    // ---------------------------------------------

    const metadata = normalize(

      (

        await item.locator(
          'ul:visible'
        ).allInnerTexts()

      ).join(' ')

    );

    check(
      validText(metadata),
      `${label}: Thiếu thông tin bổ sung`,
      result
    );

    // ---------------------------------------------
    // Kiểm tra hình ảnh
    // ---------------------------------------------

    await checkImages(

      item.locator('img:visible'),

      label,

      result

    );

    // ---------------------------------------------
    // Tổng kết từng bài liên quan
    // ---------------------------------------------

    const errors = result.errors.length - before;

    if (errors === 0) {

      result.relatedValid++;

      if (!selected && related && unique) {

        selected = related;

      }

    } else {

      result.relatedInvalid++;

    }

    console.log(

      `[${errors === 0 ? 'PASS' : 'FAIL'}] ` +

      `${label} | ${related?.title || 'Thiếu tiêu đề'} | ` +

      `${publishedDate || 'Thiếu ngày đăng'} | ` +

      `${errors} lỗi`

    );

  }

  console.log('\n===== TỔNG KẾT BÀI LIÊN QUAN =====');

  console.log(`Tổng số bài: ${total}`);

  console.log(`Bài hợp lệ: ${result.relatedValid}`);

  console.log(`Bài không hợp lệ: ${result.relatedInvalid}`);

  return selected || fallback;

}

// =====================================================
// 17. KIỂM TRA ĐƯỜNG DẪN BÀI BÁO GỐC
// =====================================================

async function checkOriginalArticle(
  page: Page,
  result: TestResult
) {

  const link = originalLink(page);

  const href = await link.getAttribute(
    'href',
    {
      timeout: 5000
    }
  ).catch(() => '') || '';

  if (!check(
    validUrl(href),
    'Đường dẫn bài báo gốc không hợp lệ',
    result
  )) {

    return;

  }

  const expectedUrl = new URL(
    href,
    page.url()
  ).href;

  console.log(
    `URL bài báo gốc: ${cleanLog(expectedUrl)}`
  );

  const context = page.context();

  let popup: Page | undefined;

  const responses = new Map<Page, Response>();

  // Theo dõi HTTP response của tab mới
  const responseHandler = (response: Response) => {

    try {

      const request = response.request();

      if (

        request.resourceType() !== 'document' ||

        !request.isNavigationRequest()

      ) {

        return;

      }

      const frame = request.frame();

      const responsePage = frame.page();

      if (

        responsePage !== page &&

        frame === responsePage.mainFrame()

      ) {

        responses.set(responsePage, response);

      }

    } catch {

      // Bỏ qua request chưa có frame

    }

  };

  context.on('response', responseHandler);

  try {

    // Mở bài báo gốc trong tab mới
    [popup] = await Promise.all([

      page.waitForEvent('popup', {
        timeout: 15000
      }),

      link.click({
        timeout: 15000
      })

    ]);

    await popup.waitForLoadState(
      'domcontentloaded',
      {
        timeout: 30000
      }
    );

    const actualUrl = popup.url();

    check(
      /^https?:\/\//.test(actualUrl),
      'Không mở được tab bài báo gốc',
      result
    );

    console.log(
      `URL tab mới: ${cleanLog(actualUrl)}`
    );

    let status = responses.get(popup)?.status();

    // Kiểm tra HTTP nếu chưa bắt được response
    if (

      status === undefined &&

      /^https?:\/\//.test(actualUrl)

    ) {

      const response = await page.request.get(

        actualUrl,

        {
          timeout: 15000,
          failOnStatusCode: false
        }

      ).catch(() => null);

      status = response?.status();

      if (response) {

        await response.dispose();

      }

    }

    check(

      status !== undefined &&

      status >= 200 &&

      status < 400,

      `Bài báo gốc phản hồi HTTP: ${status ?? 'Không phản hồi'}`,

      result

    );

    console.log(
      `HTTP bài báo gốc: ${status ?? 'Không phản hồi'}`
    );

  } catch (error) {

    check(
      false,
      `Không mở được bài báo gốc: ${String(error)}`,
      result
    );

  } finally {

    context.off('response', responseHandler);

    if (popup && !popup.isClosed()) {

      await popup.close().catch(() => {});

    }

  }

}

// =====================================================
// 18. TỔNG KẾT KẾT QUẢ KIỂM THỬ
// =====================================================

function printSummary(
  result: TestResult,
  startTime: number
) {

  printHeader(
    'TỔNG KẾT KIỂM TRA CHI TIẾT BÀI BÁO'
  );

  console.log('\n===== KẾT QUẢ TỪNG BƯỚC =====');

  for (const step of result.steps) {

    console.log(

      `[${step.status}] ${step.name} | ` +

      `${step.duration.toFixed(2)} giây`

    );

  }

  const passed = result.steps.filter(
    step => step.status === 'PASS'
  ).length;

  const failed = result.steps.filter(
    step => step.status === 'FAIL'
  ).length;

  const blocked = result.steps.filter(
    step => step.status === 'BLOCKED'
  ).length;

  console.log('\n===== THỐNG KÊ =====');

  console.log(`Tổng số bước: ${result.steps.length}`);

  console.log(`Bước PASS: ${passed}`);

  console.log(`Bước FAIL: ${failed}`);

  console.log(`Bước BLOCKED: ${blocked}`);

  console.log(`Số lần gửi OTP: ${result.otpCount}`);

  console.log(`Số lần đăng nhập: ${result.loginCount}`);

  console.log(`Tổng số bài liên quan: ${result.relatedCount}`);

  console.log(`Bài hợp lệ: ${result.relatedValid}`);

  console.log(`Bài không hợp lệ: ${result.relatedInvalid}`);

  console.log(`Tổng số ảnh kiểm tra: ${result.imageCount}`);

  console.log(`Số ảnh lỗi: ${result.imageFailed}`);

  console.log(`Tổng số lỗi: ${result.errors.length}`);

  console.log(`Tổng số cảnh báo: ${result.warnings.length}`);

  console.log(

    'Thời gian chạy: ' +

    `${((Date.now() - startTime) / 1000).toFixed(2)} giây`

  );

  if (result.errors.length > 0) {

    console.log('\n===== DANH SÁCH LỖI =====');

    result.errors.forEach((error, index) => {

      console.error(`${index + 1}. ${error}`);

    });

  }

  if (result.warnings.length > 0) {

    console.log('\n===== CẢNH BÁO =====');

    result.warnings.forEach((item, index) => {

      console.warn(`${index + 1}. ${item}`);

    });

  }

  const success =

    result.errors.length === 0 &&

    passed === 9 &&

    failed === 0 &&

    blocked === 0 &&

    result.loginCount === 1 &&

    result.otpCount === 1;

  printHeader(

    `TC23 - KẾT QUẢ: ${success ? 'PASS' : 'FAIL'}`

  );

}

// =====================================================
// 19. TEST CASE CHÍNH - TC23
// =====================================================

test(
  'TC23 - Kiểm tra toàn bộ chi tiết bài báo',

  async ({ page }, testInfo) => {

    const startTime = Date.now();

    const result: TestResult = {

      errors: [],
      warnings: [],
      steps: [],
      loginCount: 0,
      otpCount: 0,
      relatedCount: 0,
      relatedValid: 0,
      relatedInvalid: 0,
      imageCount: 0,
      imageFailed: 0

    };

    monitorWebsite(page, result);

    let article!: Article;

    let content!: Locator;

    let related: Article | undefined;

    try {

      // ===========================================
      // BƯỚC 1 - TRUY CẬP HOME
      // ===========================================

      const homeOK = await runStep(

        'Bước 1 - Truy cập Home',

        result,

        async () => {

          const response = await page.goto(

            BASE_URL,

            {
              waitUntil: 'domcontentloaded',
              timeout: 30000
            }

          );

          expect(
            response?.ok(),
            'Không truy cập được Home'
          ).toBe(true);

          await expect(
            page.locator(ARTICLE_SELECTOR).first(),
            'Không hiển thị bài báo trên Home'
          ).toBeVisible({
            timeout: 15000
          });

          console.log(
            '[PASS] Truy cập Home thành công'
          );

        }

      );

      // ===========================================
      // BƯỚC 2 - KIỂM TRA YÊU CẦU ĐĂNG NHẬP
      // ===========================================

      const loginRequired = await runStep(

        'Bước 2 - Kiểm tra yêu cầu đăng nhập',

        result,

        async () => {

          const initialArticle = await getHomeArticle(page);

          await initialArticle.link.click();

          await expect(
            phoneInput(page),
            'Không hiển thị màn hình đăng nhập khi mở bài báo'
          ).toBeVisible({
            timeout: 15000
          });

          await expect(
            sendOTPButton(page),
            'Không hiển thị nút Enviar OTP'
          ).toBeVisible({
            timeout: 15000
          });

          console.log(
            '[PASS] Hệ thống yêu cầu đăng nhập'
          );

        },

        homeOK,

        'Không truy cập được Home'

      );

      // ===========================================
      // BƯỚC 3 - ĐĂNG NHẬP OTP
      // ===========================================

      const loginOK = await runStep(

        'Bước 3 - Đăng nhập OTP',

        result,

        async () => {

          await loginByOTP(page, result);

        },

        loginRequired,

        'Không mở được màn hình đăng nhập'

      );

      // ===========================================
      // BƯỚC 4 - MỞ CHI TIẾT BÀI BÁO
      // ===========================================

      const detailOK = await runStep(

        'Bước 4 - Mở chi tiết bài báo',

        result,

        async () => {

          article = await getHomeArticle(page);

          await article.link.click();

          await verifyArticle(page, article);

          content = await getDetailContent(
            page,
            article
          );

        },

        loginOK,

        'Chưa xác nhận đăng nhập thành công'

      );

      // ===========================================
      // BƯỚC 5 - KIỂM TRA GIAO DIỆN CHI TIẾT
      // ===========================================

      await runStep(

        'Bước 5 - Kiểm tra giao diện chi tiết',

        result,

        async () => {

          await checkDetailInterface(
            page,
            content,
            result
          );

        },

        detailOK,

        'Không mở được chi tiết bài báo'

      );

      // ===========================================
      // BƯỚC 6 - KIỂM TRA DỮ LIỆU CHI TIẾT
      // ===========================================

      await runStep(

        'Bước 6 - Kiểm tra dữ liệu chi tiết',

        result,

        async () => {

          await checkDetailData(

            page,

            article,

            content,

            result

          );

        },

        detailOK,

        'Không có nội dung chi tiết'

      );

      // ===========================================
      // BƯỚC 7 - KIỂM TRA BÀI BÁO LIÊN QUAN
      // ===========================================

      await runStep(

        'Bước 7 - Kiểm tra bài báo liên quan',

        result,

        async () => {

          related = await checkRelatedArticles(

            page,

            article,

            result

          );

        },

        detailOK,

        'Không mở được chi tiết bài báo'

      );

      // ===========================================
      // BƯỚC 8 - KIỂM TRA BÀI BÁO GỐC
      // ===========================================

      await runStep(

        'Bước 8 - Kiểm tra đường dẫn bài báo gốc',

        result,

        async () => {

          await checkOriginalArticle(
            page,
            result
          );

        },

        detailOK,

        'Không mở được chi tiết bài báo'

      );

      // ===========================================
      // BƯỚC 9 - TRUY CẬP BÀI BÁO LIÊN QUAN
      // ===========================================

      await runStep(

        'Bước 9 - Truy cập bài báo liên quan',

        result,

        async () => {

          if (!related) {

            throw new Error(
              'Không có bài báo liên quan để truy cập'
            );

          }

          console.log(
            `Bài được chọn: ${related.title}`
          );

          await related.link.click();

          await verifyArticle(page, related);

        },

        detailOK && related !== undefined,

        'Không có bài báo liên quan có thể truy cập'

      );

    } catch (error) {

      check(

        false,

        `Lỗi thực thi: ${String(error)}`,

        result

      );

    } finally {

      // ===========================================
      // KIỂM TRA ĐIỀU KIỆN HOÀN THÀNH
      // ===========================================

      if (result.errors.length === 0) {

        check(

          result.loginCount === 1 &&

          result.otpCount === 1,

          'Số lần đăng nhập hoặc gửi OTP không đúng',

          result

        );

        check(

          result.steps.length === 9 &&

          result.steps.every(
            step => step.status === 'PASS'
          ),

          'Chưa hoàn thành đầy đủ 9 bước kiểm thử',

          result

        );

      }

      // ===========================================
      // CHỤP ẢNH KHI CÓ LỖI
      // ===========================================

      if (result.errors.length > 0) {

        try {

          const screenshot = await page.screenshot({

            fullPage: true,

            timeout: 5000,

            mask: [

              phoneInput(page),

              otpInputs(page)

            ]

          });

          await testInfo.attach(

            'Ảnh màn hình khi xảy ra lỗi',

            {
              body: screenshot,
              contentType: 'image/png'
            }

          );

        } catch {

          warning(

            'Không thể chụp ảnh màn hình lỗi',

            result

          );

        }

      }

      // ===========================================
      // LƯU KẾT QUẢ VÀO REPORT
      // ===========================================

      await testInfo.attach(

        'Kết quả kiểm tra chi tiết bài báo',

        {

          body: JSON.stringify(result, null, 2),

          contentType: 'application/json'

        }

      );

      printSummary(result, startTime);

    }

    // =============================================
    // ĐÁNH GIÁ KẾT QUẢ CUỐI CÙNG
    // =============================================

   expect(

  result.errors,

  `Phát hiện ${result.errors.length} lỗi:\n` +

  result.errors
    .map(error => `[TEST_DETAIL] ${error}`)
    .join('\n')

).toHaveLength(0);

  }

);

// =====================================================
// KẾT THÚC FILE 05
// =====================================================
