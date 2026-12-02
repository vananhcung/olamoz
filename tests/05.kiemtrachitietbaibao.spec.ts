
import {
  test,
  expect,
  type Page,
  type Locator
} from '@playwright/test';

// =====================================================
// 1. CẤU HÌNH
// =====================================================

const BASE_URL = 'http://olamoz.co.mz/';

const PHONE = '873297810';
const OTP = '546221';

const articleSelector =
  '.row.highlight article:visible, .row.post-list article:visible';

const invalidData = /\b(null|undefined|NaN)\b/i;

const datePattern =
  /(?:\d{2}:\d{2}\s+\d{2}\/\d{2}\/\d{4}|\d{2}\/\d{2}\/\d{4}\s+\d{2}:\d{2})/;

// Không tự động chạy lại khi FAIL
test.describe.configure({
  retries: 0
});

test.setTimeout(240000);

// =====================================================
// 2. HÀM HỖ TRỢ
// =====================================================

function printHeader(title: string) {
  console.log('\n========================================');
  console.log(title);
  console.log('========================================');
}

function normalize(text: string) {
  return text.replace(/\s+/g, ' ').trim();
}

function getArticleId(url: string): string {
  try {
    return new URL(url, BASE_URL)
      .pathname.match(/\/news\/(\d+)/)?.[1] || '';
  } catch {
    return '';
  }
}

function isValidUrl(value: string): boolean {
  try {
    if (!value.trim() || value.startsWith('#')) {
      return false;
    }

    const url = new URL(value, BASE_URL);

    return ['http:', 'https:'].includes(url.protocol);
  } catch {
    return false;
  }
}

function checkData(
  condition: boolean,
  message: string
) {
  expect.soft(condition, message).toBe(true);

  console.log(
    `[${condition ? 'PASS' : 'FAIL'}] ${message}`
  );
}

async function checkVisible(
  locator: Locator,
  message: string
) {
  await expect.soft(
    locator,
    message
  ).toBeVisible({
    timeout: 5000
  });

  console.log(
    `[${await locator.isVisible() ? 'PASS' : 'FAIL'}] ${message}`
  );
}

// =====================================================
// 3. KIỂM TRA LỖI WEBSITE
// =====================================================

function monitorWebsite(page: Page) {
  const errors = new Set<string>();

  function logError(message: string) {
    if (!errors.has(message)) {
      errors.add(message);
      console.warn(message);
    }
  }

  page.on('pageerror', error => {
    logError(
      `[JAVASCRIPT ERROR] ${error.message}`
    );
  });

  page.on('requestfailed', request => {
    logError(
      `[REQUEST FAILED] ${request.url()} - ` +
      `${request.failure()?.errorText}`
    );
  });

  page.on('response', response => {
    const type = response.request().resourceType();

    if (
      ['document', 'xhr', 'fetch'].includes(type) &&
      response.status() >= 400
    ) {
      logError(
        `[HTTP ERROR] ${response.status()} - ${response.url()}`
      );
    }
  });
}

// =====================================================
// 4. TỰ ĐỘNG CHỌN BÀI BÁO
// =====================================================

interface ArticleInfo {
  id: string;
  title: string;
  url: string;
  link: Locator;
}

async function getArticle(
  container: Page | Locator
): Promise<ArticleInfo> {

  const links = container.locator(
    'a[href*="/news/"]:visible'
  );

  const total = await links.count();

  for (let i = 0; i < total; i++) {

    const link = links.nth(i);

    const title = normalize(
      await link.innerText()
    );

    const href =
      await link.getAttribute('href') || '';

    const id = getArticleId(href);

    if (
      title &&
      id &&
      isValidUrl(href)
    ) {
      return {
        id,
        title,
        url: new URL(href, BASE_URL).href,
        link
      };
    }
  }

  throw new Error(
    'Không tìm thấy bài báo có tiêu đề và URL hợp lệ'
  );
}

async function getHomeArticle(
  page: Page
): Promise<ArticleInfo> {

  const articles = page.locator(articleSelector);

  await expect(
    articles.first(),
    'Không hiển thị danh sách bài báo'
  ).toBeVisible({
    timeout: 15000
  });

  console.log(
    `Tổng số bài báo trên Home: ${await articles.count()}`
  );

  for (let i = 0; i < await articles.count(); i++) {

    const article = await getArticle(
      articles.nth(i)
    ).catch(() => null);

    if (article) {

      console.log(`ID bài báo: ${article.id}`);
      console.log(`Tiêu đề: ${article.title}`);
      console.log(`Đường dẫn: /news/${article.id}`);

      return article;
    }
  }

  throw new Error(
    'Không tìm thấy bài báo hợp lệ trên Home'
  );
}

// =====================================================
// 5. LOCATOR ĐĂNG NHẬP
// =====================================================

function getPhoneInput(page: Page) {
  return page.getByRole('textbox', {
    name: 'Digite seu número de telefone'
  });
}

function getSendOTPButton(page: Page) {
  return page.getByRole('button', {
    name: 'Enviar OTP',
    exact: true
  }).filter({
    visible: true
  });
}

function getOTPInputs(page: Page) {
  return page.locator(
    'input[maxlength="1"]:visible'
  );
}

// =====================================================
// 6. ĐĂNG NHẬP DUY NHẤT MỘT LẦN
// =====================================================

async function loginByOTP(page: Page) {

  printHeader('ĐĂNG NHẬP BẰNG OTP');

  const phoneInput = getPhoneInput(page);

  await expect(phoneInput).toBeVisible({
    timeout: 15000
  });

  await phoneInput.click();
  await phoneInput.fill(PHONE);

  await expect(phoneInput).toHaveValue(PHONE);

  console.log(
    '[PASS] Nhập số điện thoại thành công'
  );

  // Chỉ click gửi OTP một lần

  const sendOTP = getSendOTPButton(page);

  await expect(sendOTP).toHaveCount(1);
  await expect(sendOTP).toBeEnabled();

  await sendOTP.click();

  console.log('[PASS] Đã gửi OTP');

  const otpInputs = getOTPInputs(page);

  await expect(
    otpInputs,
    'Không hiển thị đủ 6 ô OTP'
  ).toHaveCount(6, {
    timeout: 15000
  });

  console.log('[PASS] Hiển thị đủ 6 ô OTP');

  expect(OTP).toMatch(/^\d{6}$/);

  // Nhập OTP bằng thao tác bàn phím.
  // Mô phỏng người dùng nhập từng chữ số.

  for (let i = 0; i < OTP.length; i++) {

    const input = otpInputs.nth(i);

    await input.click();
    await input.fill('');

    await input.pressSequentially(
      OTP[i],
      {
        delay: 150
      }
    );

    if (i < OTP.length - 1) {
      await expect(input).toHaveValue(OTP[i]);
    }

    console.log(
      `[PASS] Đã nhập ô OTP thứ ${i + 1}`
    );
  }

  console.log('[INFO] Đã nhập đủ 6 chữ số OTP');

  // Chờ website xử lý xác thực và quay về Home

  try {

    await expect.poll(
      async () => {

        const url = new URL(page.url());

        const pathname = url.pathname.replace(
          /;jsessionid=[^/;?]*/gi,
          ''
        );

        const homeVisible = await page.locator(
          articleSelector
        ).first().isVisible();

        return (
          pathname === '/' &&
          homeVisible &&
          !(await phoneInput.isVisible()) &&
          await getOTPInputs(page).count() === 0
        );
      },
      {
        message:
          'Website chưa quay về Home sau khi nhập OTP',

        timeout: 30000
      }
    ).toBe(true);

  } catch (error) {

    console.error(
      '[FAIL] Chưa xác nhận được đăng nhập thành công'
    );

    console.log(`URL hiện tại: ${page.url()}`);

    console.log(
      'Form số điện thoại còn hiển thị:',
      await phoneInput.isVisible()
    );

    console.log(
      'Số ô OTP còn hiển thị:',
      await getOTPInputs(page).count()
    );

    const messages = await page.locator(
      '.alert:visible, ' +
      '.invalid-feedback:visible, ' +
      '[role="alert"]:visible'
    ).allInnerTexts();

    console.log(
      'Thông báo hệ thống:',
      messages.join(' | ') || 'Không tìm thấy'
    );

    throw error;
  }

  console.log('[PASS] Website đã quay về Home');
  console.log('[PASS] Đăng nhập thành công');
}

// =====================================================
// 7. LOCATOR CHI TIẾT BÀI BÁO
// =====================================================

function getHeading(
  page: Page,
  title: string
) {
  return page.getByRole('heading', {
    name: title
  }).first();
}

function getOriginalLink(page: Page) {
  return page.getByRole('link', {
    name: /Ligação original:/i
  }).first();
}

function getRelatedHeading(page: Page) {
  return page.getByText(
    'Relacionadas',
    {
      exact: true
    }
  ).first();
}

function getRelatedItems(page: Page) {
  return page.locator(
    '.col-12.item:visible'
  );
}

function getFollowButton(page: Page) {
  return page.getByText(
    /^(Não seguir|Seguir)$/i
  ).first();
}

// =====================================================
// 8. XÁC ĐỊNH VÙNG NỘI DUNG
// =====================================================

async function getDetailContent(
  page: Page,
  article: ArticleInfo
): Promise<Locator> {

  const heading = getHeading(
    page,
    article.title
  );

  await expect(heading).toBeVisible();

  const articleContent = page.locator(
    'article:visible'
  ).filter({
    has: heading
  }).filter({
    has: page.locator('figure')
  }).first();

  if (await articleContent.count() > 0) {
    return articleContent;
  }

  const content = heading.locator(
    'xpath=ancestor::div[' +
    './/figure and contains(., "Ligação original:")' +
    '][1]'
  );

  if (await content.count() > 0) {
    return content;
  }

  const fallback = heading.locator(
    'xpath=ancestor::div[.//figure][1]'
  );

  await expect(
    fallback,
    'Không xác định được vùng nội dung chi tiết'
  ).toBeVisible({
    timeout: 10000
  });

  return fallback;
}

// =====================================================
// 9. KIỂM TRA ĐIỀU HƯỚNG BÀI BÁO
// =====================================================

async function verifyArticle(
  page: Page,
  article: ArticleInfo
) {

  await expect.poll(
    () => getArticleId(page.url()),
    {
      message: 'Không mở đúng URL bài báo',
      timeout: 15000
    }
  ).toBe(article.id);

  await expect(
    getHeading(page, article.title),
    'Không hiển thị tiêu đề bài báo'
  ).toBeVisible({
    timeout: 15000
  });

  await expect(
    getPhoneInput(page),
    'Hệ thống yêu cầu đăng nhập lại'
  ).toBeHidden({
    timeout: 10000
  });

  await expect(
    getOTPInputs(page)
  ).toHaveCount(0);

  console.log('[PASS] Mở đúng chi tiết bài báo');
  console.log('[PASS] Không yêu cầu đăng nhập lại');
  console.log(`Tiêu đề: ${article.title}`);
}

// =====================================================
// 10. KIỂM TRA NGÀY GIỜ
// =====================================================

function isValidPublishedDate(text: string) {

  const dateMatch = text.match(
    /(\d{2})\/(\d{2})\/(\d{4})/
  );

  const timeMatch = text.match(
    /(\d{2}):(\d{2})/
  );

  if (!dateMatch || !timeMatch) {
    return false;
  }

  const day = Number(dateMatch[1]);
  const month = Number(dateMatch[2]);
  const year = Number(dateMatch[3]);

  const hour = Number(timeMatch[1]);
  const minute = Number(timeMatch[2]);

  if (hour > 23 || minute > 59) {
    return false;
  }

  const date = new Date(
    Date.UTC(
      year,
      month - 1,
      day,
      hour,
      minute
    )
  );

  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

// =====================================================
// 11. KIỂM TRA HÌNH ẢNH
// =====================================================

async function checkImages(
  images: Locator,
  title: string
) {

  const total = await images.count();

  console.log(`Tổng số ảnh: ${total}`);

  checkData(
    total > 0,
    `${title}: Có hình ảnh`
  );

  for (let i = 0; i < total; i++) {

    const image = images.nth(i);

    const src =
      await image.getAttribute('src') || '';

    await image.scrollIntoViewIfNeeded();

    const isLoaded = async () => {

      return image.evaluate(element => {

        const img = element as HTMLImageElement;

        return (
          img.complete &&
          img.naturalWidth > 0 &&
          img.naturalHeight > 0
        );
      });
    };

    await expect.configure({
      soft: true
    }).poll(
      isLoaded,
      {
        message:
          `${title}: Ảnh ${i + 1} không tải được - ${src}`,

        timeout: 5000
      }
    ).toBe(true);

    console.log(
      `[${await isLoaded() ? 'PASS' : 'FAIL'}] ` +
      `Ảnh ${i + 1}: ${src}`
    );
  }
}

// =====================================================
// 12. TEST CASE DUY NHẤT
// =====================================================

test(
  'TC67 - Kiểm tra toàn bộ chi tiết bài báo',

  async ({ browser }, testInfo) => {

    // Chỉ tạo một phiên trình duyệt

    const context = await browser.newContext();

    const page = await context.newPage();

    monitorWebsite(page);

    let article: ArticleInfo;

    let content: Locator;

    let relatedArticle: ArticleInfo | undefined;

    try {

      // ===============================================
      // BƯỚC 1: TRUY CẬP HOME
      // ===============================================

      await test.step(
        'Bước 1 - Truy cập Home',

        async () => {

          printHeader('BƯỚC 1 - TRUY CẬP HOME');

          const response = await page.goto(
            BASE_URL,
            {
              waitUntil: 'domcontentloaded',
              timeout: 30000
            }
          );

          expect(response).not.toBeNull();

          expect(
            response?.status() ?? 500
          ).toBeLessThan(400);

          await expect(
            page.locator(articleSelector).first()
          ).toBeVisible({
            timeout: 15000
          });

          console.log(
            '[PASS] Truy cập Home thành công'
          );
        }
      );

      // ===============================================
      // BƯỚC 2: CLICK BÀI BÁO KHI CHƯA ĐĂNG NHẬP
      // ===============================================

      await test.step(
        'Bước 2 - Kiểm tra yêu cầu đăng nhập',

        async () => {

          printHeader(
            'BƯỚC 2 - KIỂM TRA YÊU CẦU ĐĂNG NHẬP'
          );

          const initialArticle =
            await getHomeArticle(page);

          await initialArticle.link.click();

          await expect(
            getPhoneInput(page)
          ).toBeVisible({
            timeout: 15000
          });

          await expect(
            getSendOTPButton(page)
          ).toBeVisible();

          console.log(
            '[PASS] Hệ thống yêu cầu đăng nhập'
          );
        }
      );

      // ===============================================
      // BƯỚC 3: ĐĂNG NHẬP DUY NHẤT MỘT LẦN
      // ===============================================

      await test.step(
        'Bước 3 - Đăng nhập OTP',

        async () => {

          await loginByOTP(page);

        }
      );

      // ===============================================
      // BƯỚC 4: CHỌN BÀI BÁO SAU ĐĂNG NHẬP
      // ===============================================

      await test.step(
        'Bước 4 - Chọn bài báo sau đăng nhập',

        async () => {

          printHeader(
            'BƯỚC 4 - CHỌN BÀI BÁO'
          );

          // Lấy bài báo từ Home sau đăng nhập

          article = await getHomeArticle(page);

          await article.link.click();

          await verifyArticle(page, article);

          content = await getDetailContent(
            page,
            article
          );

          console.log(
            '[PASS] Truy cập chi tiết thành công'
          );
        }
      );

      // ===============================================
      // BƯỚC 5: KIỂM TRA GIAO DIỆN
      // ===============================================

      await test.step(
        'Bước 5 - Kiểm tra giao diện chi tiết',

        async () => {

          printHeader(
            'BƯỚC 5 - GIAO DIỆN CHI TIẾT'
          );

          const sections = [

            {
              name: 'Tiêu đề bài báo',
              locator: getHeading(
                page,
                article.title
              )
            },

            {
              name: 'Thông tin nguồn và ngày giờ đăng',
              locator: content.getByText(
                datePattern
              ).first()
            },

            {
              name: 'Nút theo dõi nguồn tin',
              locator: getFollowButton(page)
            },

            {
              name: 'Hình ảnh bài báo',
              locator: content.locator(
                'figure img'
              ).first()
            },

            {
              name: 'Nội dung bài báo',
              locator: content.locator(
                'p:visible'
              ).filter({
                hasNotText: article.title
              }).first()
            },

            {
              name: 'Đường dẫn bài báo gốc',
              locator: getOriginalLink(page)
            },

            {
              name: 'Mục Relacionadas',
              locator: getRelatedHeading(page)
            },

            {
              name: 'Danh sách bài báo liên quan',
              locator: getRelatedItems(page).first()
            }

          ];

          for (const section of sections) {

            await checkVisible(
              section.locator,
              section.name
            );
          }
        }
      );

      // ===============================================
      // BƯỚC 6: KIỂM TRA DỮ LIỆU CHI TIẾT
      // ===============================================

      await test.step(
        'Bước 6 - Kiểm tra dữ liệu chi tiết',

        async () => {

          printHeader(
            'BƯỚC 6 - DỮ LIỆU CHI TIẾT'
          );

          const data = await content.innerText();

          // Kiểm tra dữ liệu chung

          checkData(
            data.trim().length > 0 &&
            !invalidData.test(data),

            'Dữ liệu không rỗng, không chứa null, undefined hoặc NaN'
          );

          // Kiểm tra tiêu đề

          const actualTitle = normalize(
            await getHeading(
              page,
              article.title
            ).innerText()
          );

          checkData(
            actualTitle === normalize(article.title),

            'Tiêu đề chi tiết khớp bài báo đã chọn'
          );

          // Kiểm tra ngày giờ đăng

          const publishedDate =
            data.match(datePattern)?.[0] || '';

          console.log(
            `Ngày giờ đăng: ${publishedDate || 'Không tìm thấy'}`
          );

          checkData(
            isValidPublishedDate(publishedDate),

            'Ngày giờ đăng hợp lệ'
          );

          // Kiểm tra tên nguồn báo

          const lines = data
            .split('\n')
            .map(normalize)
            .filter(Boolean);

          const dateIndex = lines.findIndex(
            line => datePattern.test(line)
          );

          let sourceName = '';

          if (dateIndex >= 0) {

            sourceName = normalize(
              lines[dateIndex]
                .replace(datePattern, '')
                .replace(/Não seguir|Seguir/gi, '')
            );

            if (!sourceName && dateIndex > 0) {

              const previousLine =
                lines[dateIndex - 1];

              if (
                previousLine !== normalize(article.title)
              ) {
                sourceName = previousLine;
              }
            }
          }

          console.log(
            `Nguồn tin: ${sourceName || 'Không tìm thấy'}`
          );

          checkData(
            sourceName.length > 0 &&
            !invalidData.test(sourceName),

            'Tên nguồn tin hợp lệ'
          );

          // Kiểm tra nội dung bài báo

          const paragraphs = await content.locator(
            'p:visible'
          ).allInnerTexts();

          const bodyText = paragraphs

            .map(normalize)

            .filter(text =>
              text.length > 0 &&
              text !== normalize(article.title) &&
              !datePattern.test(text) &&
              !/^Ligação original:/i.test(text)
            )

            .join('\n');

          checkData(
            bodyText.length > 0,

            'Nội dung bài báo không rỗng'
          );

          console.log(
            `Độ dài nội dung: ${bodyText.length} ký tự`
          );

          // Kiểm tra trạng thái theo dõi

          const followText = await getFollowButton(
            page
          ).innerText({
            timeout: 5000
          }).catch(() => '');

          checkData(
            /^(Não seguir|Seguir)$/i.test(
              normalize(followText)
            ),

            'Trạng thái theo dõi hợp lệ'
          );

          console.log(
            `Trạng thái: ${followText}`
          );

          // Kiểm tra hình ảnh

          await checkImages(
            content.locator(
              'figure img:visible'
            ),

            article.title
          );
        }
      );

      // ===============================================
      // BƯỚC 7: KIỂM TRA DANH SÁCH BÀI LIÊN QUAN
      // ===============================================

      await test.step(
        'Bước 7 - Kiểm tra bài báo liên quan',

        async () => {

          printHeader(
            'BƯỚC 7 - BÀI BÁO LIÊN QUAN'
          );

          const items = getRelatedItems(page);

          const total = await items.count();

          console.log(
            `Tổng số bài báo liên quan: ${total}`
          );

          checkData(
            total > 0,

            'Danh sách bài báo liên quan không rỗng'
          );

          const articleIds = new Set<string>();

          for (let i = 0; i < total; i++) {

            printHeader(
              `BÀI BÁO LIÊN QUAN ${i + 1}`
            );

            const item = items.nth(i);

            const itemText = normalize(
              await item.innerText()
            );

            checkData(
              itemText.length > 0 &&
              !invalidData.test(itemText),

              `Bài ${i + 1}: Dữ liệu hợp lệ`
            );

            // Kiểm tra tiêu đề và URL

            const related = await getArticle(
              item
            ).catch(() => null);

            checkData(
              related !== null,

              `Bài ${i + 1}: Có tiêu đề và URL hợp lệ`
            );

            if (related) {

              console.log(
                `Tiêu đề: ${related.title}`
              );

              console.log(
                `ID bài báo: ${related.id}`
              );

              checkData(
                !articleIds.has(related.id) &&
                related.id !== article.id,

                `Bài ${i + 1}: Không trùng lặp`
              );

              articleIds.add(related.id);

              if (
                !relatedArticle &&
                related.id !== article.id
              ) {
                relatedArticle = related;
              }
            }

            // Kiểm tra ngày giờ đăng

            const publishedDate =
              itemText.match(datePattern)?.[0] || '';

            console.log(
              `Ngày giờ đăng: ${publishedDate || 'Không tìm thấy'}`
            );

            checkData(
              isValidPublishedDate(publishedDate),

              `Bài ${i + 1}: Ngày giờ đăng hợp lệ`
            );

            // Kiểm tra thông tin bổ sung

            const metadata = normalize(
              (
                await item.locator(
                  'ul:visible'
                ).allInnerTexts()
              ).join(' ')
            );

            console.log(
              `Thông tin bổ sung: ${metadata || 'Không tìm thấy'}`
            );

            checkData(
              metadata.length > 0 &&
              !invalidData.test(metadata),

              `Bài ${i + 1}: Có thông tin bổ sung hợp lệ`
            );

            // Kiểm tra hình ảnh

            await checkImages(
              item.locator('img:visible'),

              related?.title || `Bài liên quan ${i + 1}`
            );
          }
        }
      );

      // ===============================================
      // BƯỚC 8: KIỂM TRA LINK BÀI BÁO GỐC
      // ===============================================

      await test.step(
        'Bước 8 - Kiểm tra đường dẫn bài báo gốc',

        async () => {

          printHeader(
            'BƯỚC 8 - ĐƯỜNG DẪN BÀI BÁO GỐC'
          );

          const originalLink = getOriginalLink(page);

          const href = await originalLink.getAttribute(
            'href',
            {
              timeout: 5000
            }
          ).catch(() => null) || '';

          const valid = isValidUrl(href);

          checkData(
            valid,

            'Đường dẫn bài báo gốc hợp lệ'
          );

          if (!valid) {
            return;
          }

          console.log(
            `URL gốc: ${new URL(href, page.url()).href}`
          );

          let originalPage: Page | undefined;

          try {

            [originalPage] = await Promise.all([

              page.waitForEvent(
                'popup',
                {
                  timeout: 15000
                }
              ),

              originalLink.click()

            ]);

            await originalPage.waitForLoadState(
              'domcontentloaded',
              {
                timeout: 30000
              }
            );

            checkData(
              /^https?:\/\//.test(originalPage.url()),

              'Mở tab bài báo gốc thành công'
            );

            console.log(
              `URL tab mới: ${originalPage.url()}`
            );

            // Kiểm tra HTTP của trang gốc

            const response = await page.request.get(
              originalPage.url(),
              {
                timeout: 15000,
                failOnStatusCode: false
              }
            ).catch(() => null);

            checkData(
              response !== null &&
              response.status() >= 200 &&
              response.status() < 400,

              `Phản hồi HTTP nguồn gốc: ${response?.status() ?? 'Không phản hồi'}`
            );

          } catch (error) {

            checkData(
              false,

              `Không mở được bài báo gốc: ${String(error)}`
            );

          } finally {

            if (originalPage) {
              await originalPage.close();
            }
          }
        }
      );

      // ===============================================
      // BƯỚC 9: TRUY CẬP BÀI BÁO LIÊN QUAN
      // ===============================================

      await test.step(
        'Bước 9 - Truy cập bài báo liên quan',

        async () => {

          printHeader(
            'BƯỚC 9 - MỞ BÀI BÁO LIÊN QUAN'
          );

          if (!relatedArticle) {

            checkData(
              false,

              'Không có bài báo liên quan hợp lệ để truy cập'
            );

            return;
          }

          console.log(
            `Bài báo được chọn: ${relatedArticle.title}`
          );

          await relatedArticle.link.click();

          await verifyArticle(
            page,
            relatedArticle
          );

          console.log(
            '[PASS] Truy cập đúng bài báo liên quan'
          );

          console.log(
            '[PASS] Không yêu cầu nhập lại số điện thoại hoặc OTP'
          );
        }
      );

    } catch (error) {

      // Lưu ảnh màn hình khi gặp lỗi

      await testInfo.attach(
        'Ảnh màn hình khi xảy ra lỗi',
        {
          body: await page.screenshot({
            fullPage: true
          }),

          contentType: 'image/png'
        }
      ).catch(() => {});

      throw error;

    } finally {

      // ===============================================
      // TỔNG KẾT
      // ===============================================

      printHeader('TỔNG KẾT KẾT QUẢ');

      console.log(
        `Tổng số lỗi: ${testInfo.errors.length}`
      );

      console.log(
        `KẾT QUẢ: ${
          testInfo.errors.length > 0
            ? 'FAIL'
            : 'Xem kết quả cuối trong Playwright Report'
        }`
      );

      for (const error of testInfo.errors) {

        console.error(
          `LỖI: ${error.message}`
        );
      }

      await context.close();

      console.log(
        '[INFO] Đã đóng phiên trình duyệt'
      );
    }
  }
);
