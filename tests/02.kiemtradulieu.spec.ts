import { test, expect, type Locator } from '@playwright/test';

test('TC02 - Kiểm tra giao diện và dữ liệu Home', async ({ page }) => {

  test.setTimeout(120000);

  // ==================================================
  // 1. CẤU HÌNH KIỂM THỬ
  // ==================================================

  const website = 'http://olamoz.co.mz/';

  const MAX_DAYS = 7;

  const MIN_TEMPERATURE = -50;
  const MAX_TEMPERATURE = 60;

  const SECTION_TIMEOUT = 10000;

  // Giữ nguyên yêu cầu kiểm tra Africa/Maputo
  const CHECK_WEATHER_LOCATION = true;

  // Giữ nguyên yêu cầu bắt buộc có tỷ số
  // Nếu website có trận chưa diễn ra cần điều chỉnh
  // theo trạng thái thực tế của từng trận đấu
  const REQUIRE_SCORE = true;

  // Chưa mặc định mã tiền tệ nào là bắt buộc
  // Ví dụ nếu nghiệp vụ yêu cầu:
  // const REQUIRED_CURRENCIES = ['USD', 'EUR', 'ZAR'];

  const REQUIRED_CURRENCIES: string[] = [];

  const sections = [
    'Notícias quentes',
    'Últimas notícias',
    'Futebol',
    'Tempo',
    'Taxa de câmbio'
  ];

  const sectionNames: Record<string, string> = {
    'Notícias quentes': 'Tin nóng (Notícias quentes)',
    'Últimas notícias': 'Tin mới nhất (Últimas notícias)',
    'Futebol': 'Bóng đá (Futebol)',
    'Tempo': 'Thời tiết (Tempo)',
    'Taxa de câmbio': 'Tỷ giá (Taxa de câmbio)'
  };

  let totalArticles = 0;
  let oldArticles = 0;

  let totalMatches = 0;

  let totalCurrencies = 0;
  let duplicateCurrencies = 0;

  let passedSections = 0;
  let failedSections = 0;

  const failureReasons = new Set<string>();

  const sectionResults: {
    name: string;
    status: string;
    errors: number;
  }[] = [];

  // ==================================================
  // 2. HÀM DÙNG CHUNG
  // ==================================================

  // 2.1. Ghi nhận lỗi
  // Không tạo nhiều assertion cho cùng một nguyên nhân
  // HOME_DETAIL dùng để nhận diện lỗi khi gửi Discord

  function reportFailure(reason: string) {

    if (failureReasons.has(reason)) {
      return;
    }

    failureReasons.add(reason);

    console.error(`[FAIL] ${reason}`);

    expect.soft(
      false,
      `[HOME_DETAIL] ${reason}`
    ).toBeTruthy();

  }

  // 2.2. Kiểm tra giá trị null, undefined, NaN

  function getInvalidValue(
    value: string
  ): string | null {

    const result = value
      .trim()
      .match(/^(null|undefined|NaN)$/i);

    if (!result) {
      return null;
    }

    return result[0];

  }

  // 2.3. Kiểm tra dữ liệu bắt buộc

  function validateRequiredField(
    value: string,
    context: string,
    field: string
  ): boolean {

    const actualValue = value.trim();

    if (actualValue === '') {

      reportFailure(
        `${context} không hiển thị ${field}.`
      );

      return false;

    }

    const invalidValue = getInvalidValue(actualValue);

    if (invalidValue !== null) {

      reportFailure(
        `${context}, ${field} đang hiển thị ${invalidValue}.`
      );

      return false;

    }

    return true;

  }

  // 2.4. Tách nội dung thành từng dòng

  function splitLines(data: string): string[] {

    return data
      .split(/\r?\n/)
      .map(line => line.trim())
      .filter(line => line !== '');

  }

  // 2.5. Quy đổi thời gian bài báo thành ngày

  function convertToDays(
    value: number,
    unit: string
  ): number {

    const normalizedUnit = unit.toLowerCase();

    if (normalizedUnit.startsWith('segundo')) {
      return value / 86400;
    }

    if (normalizedUnit.startsWith('minuto')) {
      return value / 1440;
    }

    if (normalizedUnit.startsWith('hora')) {
      return value / 24;
    }

    if (normalizedUnit.startsWith('dia')) {
      return value;
    }

    if (normalizedUnit.startsWith('semana')) {
      return value * 7;
    }

    if (normalizedUnit.startsWith('m')) {
      return value * 30;
    }

    if (normalizedUnit.startsWith('ano')) {
      return value * 365;
    }

    return NaN;

  }

  // 2.6. Tìm vùng chứa dữ liệu của từng khu vực

  async function findSection(
    name: string,
    heading: Locator
  ): Promise<Locator | null> {

    // Dựa trên cấu trúc div của code cũ
    // Ưu tiên vùng gần tiêu đề có nội dung phù hợp

    const containers = heading.locator(
      'xpath=ancestor::div'
    );

    const count = await containers.count();

    let fallback: Locator | null = null;

    for (let i = count - 1; i >= 0; i--) {

      const container = containers.nth(i);

      if (!(await container.isVisible())) {
        continue;
      }

      const text = await container.innerText({
        timeout: 2000
      });

      const content = text.replace(name, '').trim();

      // Không lấy vùng cha chứa nhiều khu vực khác

      const containsOtherSections = sections.some(
        otherName =>
          otherName !== name &&
          splitLines(text).includes(otherName)
      );

      if (containsOtherSections) {
        continue;
      }

      if (content === '') {
        continue;
      }

      if (!fallback) {
        fallback = container;
      }

      if (
        name === 'Notícias quentes' ||
        name === 'Últimas notícias'
      ) {

        if (
          await container.locator('article:visible').count() > 0
        ) {
          return container;
        }

      }

      if (name === 'Futebol') {

        if (
          /\bVS\b|\d{1,2}:\d{2}|\b(null|undefined|NaN)\b/i
            .test(content)
        ) {
          return container;
        }

      }

      if (name === 'Tempo') {

        if (
          /°|Africa\/Maputo|\b(null|undefined|NaN)\b/i
            .test(content)
        ) {
          return container;
        }

      }

      if (name === 'Taxa de câmbio') {

        if (
          /\bCompra\b|\bVenda\b|\b(null|undefined|NaN)\b/i
            .test(content)
        ) {
          return container;
        }

      }

    }

    return fallback;

  }

  // ==================================================
  // 3. TRUY CẬP WEBSITE
  // ==================================================

  console.log('\n========================================');
  console.log('TC02 - KIỂM TRA TRANG HOME');
  console.log('========================================');

  await test.step('Truy cập website', async () => {

    const response = await page.goto(website, {
      waitUntil: 'load',
      timeout: 45000
    });

    expect(
      response?.ok(),
      `Không truy cập được trang Home. HTTP: ${
        response?.status() ?? 'Không có phản hồi'
      }`
    ).toBeTruthy();

    await expect(page).toHaveURL(/olamoz\.co\.mz/);

    console.log('[PASS] Truy cập website thành công');

    console.log('URL:', page.url());

  });

  // ==================================================
  // 4. KIỂM TRA TỪNG KHU VỰC TRÊN HOME
  // ==================================================

  for (const name of sections) {

    await test.step(`Kiểm tra ${name}`, async () => {

      const sectionName = sectionNames[name];

      const prefix =
        `Tại màn hình Home, khu vực ${sectionName}`;

      const errorsBefore = failureReasons.size;

      console.log('\n========================================');
      console.log(`KIỂM TRA ${sectionName.toUpperCase()}`);
      console.log('========================================');

      try {

        // ----------------------------------------------
        // 4.1. Kiểm tra tiêu đề khu vực
        // ----------------------------------------------

        const heading = page
          .getByText(name, { exact: true })
          .first();

        const headingVisible = await heading.waitFor({
          state: 'visible',
          timeout: SECTION_TIMEOUT
        }).then(
          () => true,
          () => false
        );

        if (!headingVisible) {

          reportFailure(
            `Tại màn hình Home, không tìm thấy ` +
            `tiêu đề khu vực ${sectionName}.`
          );

          return;

        }

        console.log(`[PASS] Hiển thị tiêu đề ${name}`);

        // ----------------------------------------------
        // 4.2. Tìm vùng dữ liệu
        // ----------------------------------------------

        let section = await findSection(name, heading);

        // Chờ dữ liệu tải động nếu chưa tìm thấy

        const deadline = Date.now() + SECTION_TIMEOUT;

        while (!section && Date.now() < deadline) {

          await page.waitForTimeout(500);

          section = await findSection(name, heading);

        }

        if (!section) {

          reportFailure(
            `${prefix} không tìm thấy vùng dữ liệu.`
          );

          return;

        }

        // ----------------------------------------------
        // 4.3. Lấy dữ liệu thực tế
        // ----------------------------------------------

        const data = await section.innerText();

        const actualData = data.replace(name, '').trim();

        const lines = splitLines(actualData);

        console.log('\n--- DỮ LIỆU THỰC TẾ ---');
        console.log(data);

        // ----------------------------------------------
        // 4.4. Kiểm tra toàn bộ dữ liệu bị rỗng
        // ----------------------------------------------

        if (actualData === '') {

          reportFailure(
            `${prefix} không hiển thị dữ liệu.`
          );

          return;

        }

        // ----------------------------------------------
        // 4.5. Kiểm tra cả khu vực chỉ hiển thị
        // null, undefined hoặc NaN
        // ----------------------------------------------

        const invalidSection = getInvalidValue(actualData);

        if (invalidSection !== null) {

          reportFailure(
            `${prefix} đang hiển thị dữ liệu ${invalidSection}.`
          );

          return;

        }

        // ==================================================
        // 5. KIỂM TRA TIN NÓNG VÀ TIN MỚI NHẤT
        // ==================================================

        if (
          name === 'Notícias quentes' ||
          name === 'Últimas notícias'
        ) {

          const articles = section.locator(
            'article:visible'
          );

          const articleCount = await articles.count();

          console.log('\nTổng số bài viết:', articleCount);

          if (articleCount === 0) {

            reportFailure(
              `${prefix} không tìm thấy bài viết nào.`
            );

            return;

          }

          totalArticles += articleCount;

          for (let i = 0; i < articleCount; i++) {

            const article = articles.nth(i);

            const articleErrors = failureReasons.size;

            const articleData = await article.innerText();

            const articleLines = splitLines(articleData);

            // Giữ cấu trúc dữ liệu bài viết của code cũ

            const title = articleLines[0] || '';

            const category = articleLines[1] || '';

            const sourceAndTime =
              articleLines.slice(2).join(' ').trim();

            const articleContext =
              `${prefix}, bài viết thứ ${i + 1}`;

            console.log(`\n--- BÀI VIẾT ${i + 1} ---`);

            console.log('Tiêu đề:', title || 'Rỗng');

            console.log('Danh mục:', category || 'Rỗng');

            console.log(
              'Nguồn và thời gian:',
              sourceAndTime || 'Rỗng'
            );

            // ------------------------------------------
            // 5.1. Kiểm tra tiêu đề
            // ------------------------------------------

            const validTitle = validateRequiredField(
              title,
              articleContext,
              'tiêu đề'
            );

            const articleName = validTitle
              ? `${prefix}, bài viết "${title}"`
              : articleContext;

            // ------------------------------------------
            // 5.2. Kiểm tra danh mục
            // ------------------------------------------

            validateRequiredField(
              category,
              articleName,
              'danh mục'
            );

            // ------------------------------------------
            // 5.3. Kiểm tra nguồn tin và thời gian
            // ------------------------------------------

            const validSourceAndTime =
              validateRequiredField(
                sourceAndTime,
                articleName,
                'nguồn tin và thời gian đăng bài'
              );

            if (validSourceAndTime) {

              // ----------------------------------------
              // 5.4. Tìm thời gian đăng bài
              // ----------------------------------------

              const time = sourceAndTime.match(
                /(\d+)\s*(segundos?|minutos?|horas?|dias?|semanas?|m[eê]s|meses|anos?)\s+atr[aá]s/i
              );

              if (!time) {

                const invalidTime = sourceAndTime.match(
                  /\b(null|undefined|NaN)\b/i
                );

                if (invalidTime) {

                  reportFailure(
                    `${articleName}, dữ liệu nguồn tin ` +
                    `hoặc thời gian đang hiển thị ` +
                    `${invalidTime[0]}.`
                  );

                } else {

                  reportFailure(
                    `${articleName} không tìm thấy ` +
                    `thời gian đăng bài hợp lệ. ` +
                    `Dữ liệu thực tế: ${sourceAndTime}.`
                  );

                }

              } else {

                const value = Number(time[1]);

                const unit = time[2];

                // --------------------------------------
                // 5.5. Kiểm tra tên nguồn tin
                // --------------------------------------

                const source = sourceAndTime
                  .replace(time[0], '')
                  .trim();

                validateRequiredField(
                  source,
                  articleName,
                  'tên nguồn tin'
                );

                // --------------------------------------
                // 5.6. Kiểm tra bài viết quá 7 ngày
                // --------------------------------------

                const days = convertToDays(value, unit);

                console.log('Nguồn tin:', source);

                console.log('Thời gian đăng:', time[0]);

                console.log('Số ngày:', days.toFixed(2));

                if (!Number.isFinite(days)) {

                  reportFailure(
                    `${articleName} không thể xác định ` +
                    `số ngày đăng bài.`
                  );

                } else if (days > MAX_DAYS) {

                  oldArticles++;

                  reportFailure(
                    `${articleName} đã quá ${MAX_DAYS} ngày. ` +
                    `Thời gian đăng thực tế: ${time[0]}.`
                  );

                }

              }

            }

            // ------------------------------------------
            // 5.7. Tổng kết từng bài viết
            // ------------------------------------------

            if (failureReasons.size === articleErrors) {

              console.log(
                '[PASS] Dữ liệu bài viết hợp lệ'
              );

            } else {

              console.log(
                '[FAIL] Dữ liệu bài viết không hợp lệ'
              );

            }

          }

        }

        // ==================================================
        // 6. KIỂM TRA DỮ LIỆU BÓNG ĐÁ
        // ==================================================

        if (name === 'Futebol') {

          // ----------------------------------------------
          // 6.1. Tìm vị trí VS của từng trận đấu
          // ----------------------------------------------

          const matchIndexes: number[] = [];

          for (let i = 0; i < lines.length; i++) {

            if (lines[i].toUpperCase() === 'VS') {

              matchIndexes.push(i);

            }

          }

          totalMatches = matchIndexes.length;

          console.log(
            '\nTổng số trận đấu:',
            totalMatches
          );

          if (totalMatches === 0) {

            const invalid = actualData.match(
              /\b(null|undefined|NaN)\b/i
            );

            if (invalid) {

              reportFailure(
                `${prefix} đang hiển thị dữ liệu ` +
                `${invalid[0]} và không xác định được trận đấu.`
              );

            } else {

              reportFailure(
                `${prefix} không tìm thấy trận đấu ` +
                `hoặc không có ký hiệu VS.`
              );

            }

            return;

          }

          // ----------------------------------------------
          // 6.2. Kiểm tra từng trận đấu
          // ----------------------------------------------

          for (let i = 0; i < matchIndexes.length; i++) {

            const index = matchIndexes[i];

            const matchErrors = failureReasons.size;

            const matchTime = lines[index - 3] || '';

            const matchDate = lines[index - 2] || '';

            const team1 = lines[index - 1] || '';

            const team2 = lines[index + 1] || '';

            const matchContext =
              `${prefix}, trận đấu thứ ${i + 1}`;

            console.log(`\n--- TRẬN ĐẤU ${i + 1} ---`);

            console.log('Ngày:', matchDate || 'Rỗng');

            console.log('Giờ:', matchTime || 'Rỗng');

            console.log('Đội 1:', team1 || 'Rỗng');

            console.log('Đội 2:', team2 || 'Rỗng');

            // ------------------------------------------
            // 6.3. Kiểm tra tên đội bóng
            // ------------------------------------------

            const validTeam1 = validateRequiredField(
              team1,
              matchContext,
              'tên đội bóng thứ nhất'
            );

            const validTeam2 = validateRequiredField(
              team2,
              matchContext,
              'tên đội bóng thứ hai'
            );

            const matchName =
              validTeam1 && validTeam2
                ? `${prefix}, trận ${team1} VS ${team2}`
                : matchContext;

            if (
              validTeam1 &&
              validTeam2 &&
              team1.toLowerCase() === team2.toLowerCase()
            ) {

              reportFailure(
                `${matchName} đang hiển thị ` +
                `hai đội bóng trùng tên.`
              );

            }

            // ------------------------------------------
            // 6.4. Kiểm tra giờ thi đấu
            // ------------------------------------------

            const validTime = validateRequiredField(
              matchTime,
              matchName,
              'giờ thi đấu'
            );

            if (
              validTime &&
              !/^([01]\d|2[0-3]):[0-5]\d$/.test(matchTime)
            ) {

              reportFailure(
                `${matchName} hiển thị giờ thi đấu ` +
                `không hợp lệ. Giá trị thực tế: ${matchTime}.`
              );

            }

            // ------------------------------------------
            // 6.5. Kiểm tra ngày thi đấu
            // ------------------------------------------

            const validDate = validateRequiredField(
              matchDate,
              matchName,
              'ngày thi đấu'
            );

            if (
              validDate &&
              !/^(0?[1-9]|[12]\d|3[01])\/(0?[1-9]|1[0-2])$/
                .test(matchDate)
            ) {

              reportFailure(
                `${matchName} hiển thị ngày thi đấu ` +
                `không hợp lệ. Giá trị thực tế: ${matchDate}.`
              );

            }

            // ------------------------------------------
            // 6.6. Tách vùng tỷ số của từng trận
            // Không lấy tỷ số từ trận đấu tiếp theo
            // ------------------------------------------

            const nextVsIndex = matchIndexes[i + 1];

            const scoreEnd =
              nextVsIndex !== undefined
                ? Math.max(index + 2, nextVsIndex - 3)
                : lines.length;

            const scoreLines = lines.slice(
              index + 2,
              scoreEnd
            );

            const scoreText = scoreLines.join(' ').trim();

            console.log(
              'Tỷ số thực tế:',
              scoreText || 'Không hiển thị'
            );

            // ------------------------------------------
            // 6.7. Kiểm tra không có tỷ số
            // ------------------------------------------

            if (
              scoreText === '' ||
              scoreText === '-'
            ) {

              if (REQUIRE_SCORE) {

                reportFailure(
                  `${matchName} không hiển thị tỷ số.`
                );

              } else {

                console.log(
                  '[INFO] Không bắt buộc hiển thị tỷ số'
                );

              }

            } else {

              let score1 = '';

              let score2 = '';

              let parsed = false;

              // Trường hợp mỗi thành phần nằm một dòng
              // Ví dụ: 2, -, 3
              // Hoặc: null, -, 3

              const separatorIndex =
                scoreLines.indexOf('-');

              if (separatorIndex >= 0) {

                score1 = scoreLines
                  .slice(0, separatorIndex)
                  .join(' ')
                  .trim();

                score2 = scoreLines
                  .slice(separatorIndex + 1)
                  .join(' ')
                  .trim();

                parsed = true;

              } else {

                // Trường hợp tỷ số nằm cùng một dòng
                // Ví dụ: 2 - 3 hoặc 2-3

                const result = scoreText.match(
                  /^(-?\d+|null|undefined|NaN)?\s*-\s*(-?\d+|null|undefined|NaN)?$/i
                );

                if (result) {

                  score1 = result[1] || '';

                  score2 = result[2] || '';

                  parsed = true;

                }

              }

              // ----------------------------------------
              // 6.8. Kiểm tra định dạng tỷ số
              // ----------------------------------------

              if (!parsed) {

                const invalidScore =
                  getInvalidValue(scoreText);

                if (invalidScore !== null) {

                  reportFailure(
                    `${matchName}, dữ liệu tỷ số ` +
                    `đang hiển thị ${invalidScore}.`
                  );

                } else {

                  reportFailure(
                    `${matchName} hiển thị sai ` +
                    `định dạng tỷ số. ` +
                    `Giá trị thực tế: ${scoreText}.`
                  );

                }

              } else {

                const invalidScore1 =
                  getInvalidValue(score1);

                const invalidScore2 =
                  getInvalidValue(score2);

                // --------------------------------------
                // 6.9. Cả hai đội đều thiếu tỷ số
                // --------------------------------------

                if (!score1 && !score2) {

                  if (REQUIRE_SCORE) {

                    reportFailure(
                      `${matchName} không hiển thị ` +
                      `tỷ số của cả hai đội.`
                    );

                  }

                } else if (
                  invalidScore1 !== null &&
                  invalidScore2 !== null &&
                  invalidScore1.toLowerCase() ===
                  invalidScore2.toLowerCase()
                ) {

                  // ------------------------------------
                  // 6.10. Cả hai tỷ số cùng bị null
                  // undefined hoặc NaN
                  // ------------------------------------

                  reportFailure(
                    `${matchName}, tỷ số của cả hai đội ` +
                    `đang hiển thị ${invalidScore1}.`
                  );

                } else {

                  // ------------------------------------
                  // 6.11. Kiểm tra tỷ số từng đội
                  // ------------------------------------

                  const scores = [
                    {
                      team: validTeam1 ? team1 : 'thứ nhất',
                      value: score1
                    },
                    {
                      team: validTeam2 ? team2 : 'thứ hai',
                      value: score2
                    }
                  ];

                  for (const score of scores) {

                    const field =
                      `tỷ số đội ${score.team}`;

                    const validScore =
                      validateRequiredField(
                        score.value,
                        matchName,
                        field
                      );

                    if (!validScore) {
                      continue;
                    }

                    // Kiểm tra tỷ số âm

                    if (/^-\d+$/.test(score.value)) {

                      reportFailure(
                        `${matchName}, ${field} ` +
                        `đang hiển thị giá trị âm ` +
                        `(${score.value}).`
                      );

                      continue;

                    }

                    // Kiểm tra tỷ số là số nguyên

                    if (!/^\d+$/.test(score.value)) {

                      reportFailure(
                        `${matchName}, ${field} ` +
                        `không phải số nguyên hợp lệ. ` +
                        `Giá trị thực tế: ${score.value}.`
                      );

                      continue;

                    }

                    console.log(
                      `[PASS] ${field}: ${score.value}`
                    );

                  }

                }

              }

            }

            // ------------------------------------------
            // 6.12. Tổng kết từng trận đấu
            // ------------------------------------------

            if (failureReasons.size === matchErrors) {

              console.log(
                '[PASS] Dữ liệu trận đấu hợp lệ'
              );

            } else {

              console.log(
                '[FAIL] Dữ liệu trận đấu không hợp lệ'
              );

            }

          }

        }

        // ==================================================
        // 7. KIỂM TRA DỮ LIỆU THỜI TIẾT
        // ==================================================

        if (name === 'Tempo') {

          console.log(
            '\n--- KIỂM TRA CHI TIẾT THỜI TIẾT ---'
          );

          // ----------------------------------------------
          // 7.1. Tìm nhiệt độ hợp lệ hoặc giá trị lỗi
          // ----------------------------------------------

          const temperatureMatch = actualData.match(
            /(-?\d+(?:[.,]\d+)?|null|undefined|NaN)\s*°/i
          );

          // ----------------------------------------------
          // 7.2. Kiểm tra không tìm thấy nhiệt độ
          // ----------------------------------------------

          if (!temperatureMatch) {

            const invalidValue = actualData.match(
              /\b(null|undefined|NaN)\b/i
            );

            if (invalidValue) {

              reportFailure(
                `${prefix} đang hiển thị dữ liệu ` +
                `${invalidValue[0]}.`
              );

            } else {

              reportFailure(
                `${prefix} không tìm thấy ` +
                `giá trị nhiệt độ hợp lệ.`
              );

            }

          } else {

            const temperatureText =
              temperatureMatch[1].trim();

            const invalidTemperature =
              getInvalidValue(temperatureText);

            // ------------------------------------------
            // 7.3. Kiểm tra nhiệt độ null
            // undefined hoặc NaN
            // ------------------------------------------

            if (invalidTemperature !== null) {

              reportFailure(
                `${prefix}, giá trị nhiệt độ ` +
                `đang hiển thị ${invalidTemperature}.`
              );

              console.log(
                'Giá trị thực tế:',
                temperatureMatch[0]
              );

              console.log(
                'Kết quả mong muốn: ' +
                'Hiển thị nhiệt độ hợp lệ'
              );

            } else {

              // ----------------------------------------
              // 7.4. Chuyển đổi nhiệt độ thành số
              // ----------------------------------------

              const temperature = Number(
                temperatureText.replace(',', '.')
              );

              console.log(
                'Nhiệt độ thực tế:',
                `${temperature}°C`
              );

              // ----------------------------------------
              // 7.5. Kiểm tra nhiệt độ hợp lệ
              // ----------------------------------------

              if (!Number.isFinite(temperature)) {

                reportFailure(
                  `${prefix}, nhiệt độ không phải ` +
                  `số hợp lệ. Giá trị thực tế: ` +
                  `${temperatureText}.`
                );

              } else if (
                temperature < MIN_TEMPERATURE
              ) {

                reportFailure(
                  `${prefix}, nhiệt độ quá thấp. ` +
                  `Giá trị thực tế: ${temperature}°C. ` +
                  `Giới hạn tối thiểu: ` +
                  `${MIN_TEMPERATURE}°C.`
                );

              } else if (
                temperature > MAX_TEMPERATURE
              ) {

                reportFailure(
                  `${prefix}, nhiệt độ quá cao. ` +
                  `Giá trị thực tế: ${temperature}°C. ` +
                  `Giới hạn tối đa: ` +
                  `${MAX_TEMPERATURE}°C.`
                );

              } else {

                console.log(
                  `[PASS] Nhiệt độ hợp lệ: ` +
                  `${temperature}°C`
                );

              }

            }

            // ------------------------------------------
            // 7.6. Kiểm tra các dữ liệu thời tiết khác
            // bị null, undefined, NaN
            // ------------------------------------------

            const remainingWeatherData = actualData
              .replace(temperatureMatch[0], '');

            const otherInvalidValues =
              remainingWeatherData.match(
                /\b(null|undefined|NaN)\b/gi
              ) || [];

            for (const value of new Set(otherInvalidValues)) {

              reportFailure(
                `${prefix}, dữ liệu khác ngoài nhiệt độ ` +
                `đang hiển thị ${value}.`
              );

            }

          }

          // ----------------------------------------------
          // 7.7. Kiểm tra ngày tháng tiếng Bồ Đào Nha
          // ----------------------------------------------

          const weatherDate = actualData.match(
            /\b\d{1,2}\s+(?:de\s+)?(?:janeiro|fevereiro|março|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro)\b/i
          );

          if (!weatherDate) {

            reportFailure(
              `${prefix} không hiển thị ngày tháng ` +
              `hoặc sai định dạng ngày tháng.`
            );

          } else {

            console.log(
              `[PASS] Ngày tháng thời tiết: ` +
              `${weatherDate[0]}`
            );

          }

          // ----------------------------------------------
          // 7.8. Kiểm tra khu vực Africa/Maputo
          // ----------------------------------------------

          if (CHECK_WEATHER_LOCATION) {

            if (!actualData.includes('Africa/Maputo')) {

              reportFailure(
                `${prefix} không hiển thị ` +
                `khu vực Africa/Maputo.`
              );

            } else {

              console.log(
                '[PASS] Hiển thị khu vực Africa/Maputo'
              );

            }

          }

        }

        // ==================================================
        // 8. KIỂM TRA DỮ LIỆU TỶ GIÁ
        // ==================================================

        if (name === 'Taxa de câmbio') {

          console.log(
            '\n--- KIỂM TRA CHI TIẾT TỶ GIÁ ---'
          );

          // ----------------------------------------------
          // 8.1. Lưu danh sách mã tiền tệ
          // ----------------------------------------------

          const currencyMap = new Map<string, string>();

          const checkedCurrencyRows = new Set<string>();

          const currencyIndexes: number[] = [];

          for (let i = 0; i < lines.length; i++) {

            if (
              /^[A-Z]{3}$/.test(lines[i]) &&
              !getInvalidValue(lines[i])
            ) {

              currencyIndexes.push(i);

            }

          }

          // ----------------------------------------------
          // 8.2. Không có dữ liệu tỷ giá
          // ----------------------------------------------

          if (currencyIndexes.length === 0) {

            const invalidCurrencyData = actualData.match(
              /\b(null|undefined|NaN)\b/i
            );

            if (invalidCurrencyData) {

              reportFailure(
                `${prefix} đang hiển thị dữ liệu ` +
                `${invalidCurrencyData[0]}.`
              );

            } else if (
              /\bCompra\b|\bVenda\b/i.test(actualData)
            ) {

              reportFailure(
                `${prefix} có dữ liệu giá mua hoặc giá bán ` +
                `nhưng không tìm thấy mã tiền tệ hợp lệ.`
              );

            } else {

              reportFailure(
                `${prefix} không hiển thị dữ liệu ` +
                `của bất kỳ loại tiền tệ nào.`
              );

            }

            return;

          }

          // ----------------------------------------------
          // 8.3. Kiểm tra giá mua hoặc bán không có mã
          // ở đầu danh sách
          // ----------------------------------------------

          const beforeFirstCurrency = lines
            .slice(0, currencyIndexes[0])
            .join(' ');

          if (
            /\bCompra\b|\bVenda\b/i.test(beforeFirstCurrency)
          ) {

            reportFailure(
              `${prefix} có giá mua hoặc giá bán ` +
              `không xác định được mã tiền tệ.`
            );

          }

          // ----------------------------------------------
          // 8.4. Kiểm tra từng loại tiền tệ
          // ----------------------------------------------

          for (let i = 0; i < currencyIndexes.length; i++) {

            const startIndex = currencyIndexes[i];

            const endIndex =
              currencyIndexes[i + 1] ?? lines.length;

            const currency = lines[startIndex];

            const currencyLines = lines.slice(
              startIndex + 1,
              endIndex
            );

            const currencyContext =
              `${prefix}, mã tiền tệ ${currency}`;

            const currencyErrors = failureReasons.size;

            // Tìm giá mua và giá bán theo nhãn
            // Không lấy cố định theo vị trí dòng

            const buyLines = currencyLines.filter(
              line => /^Compra\b/i.test(line)
            );

            const sellLines = currencyLines.filter(
              line => /^Venda\b/i.test(line)
            );

            const buyLine = buyLines[0] || '';

            const sellLine = sellLines[0] || '';

            const buyText = buyLine
              .replace(/^Compra\b/i, '')
              .trim();

            const sellText = sellLine
              .replace(/^Venda\b/i, '')
              .trim();

            // ------------------------------------------
            // 8.5. Hạn chế kiểm tra bản ghi trùng
            // ------------------------------------------

            const signature = JSON.stringify(
              currencyLines
            );

            const rowKey = `${currency}:${signature}`;

            if (checkedCurrencyRows.has(rowKey)) {

              duplicateCurrencies++;

              console.log(
                `[SKIP] ${currency}: ` +
                `Dữ liệu trùng hoàn toàn, không kiểm tra lại`
              );

              continue;

            }

            checkedCurrencyRows.add(rowKey);

            // ------------------------------------------
            // 8.6. Cùng mã nhưng khác dữ liệu
            // ------------------------------------------

            if (
              currencyMap.has(currency) &&
              currencyMap.get(currency) !== signature
            ) {

              reportFailure(
                `${currencyContext} đang hiển thị ` +
                `nhiều bộ dữ liệu không đồng nhất. ` +
                `Dữ liệu trước: ${currencyMap.get(currency)}. ` +
                `Dữ liệu hiện tại: ${signature}.`
              );

            } else {

              currencyMap.set(currency, signature);

            }

            console.log(
              `\n--- TIỀN TỆ: ${currency} ---`
            );

            console.log(
              'Giá mua:',
              buyText || 'Không hiển thị'
            );

            console.log(
              'Giá bán:',
              sellText || 'Không hiển thị'
            );

            // ------------------------------------------
            // 8.7. Kiểm tra nhãn giá mua, giá bán lặp
            // ------------------------------------------

            if (
              buyLines.length > 1 ||
              sellLines.length > 1
            ) {

              reportFailure(
                `${currencyContext} có nhiều dòng giá mua ` +
                `hoặc giá bán trong cùng vùng dữ liệu. ` +
                `Cần kiểm tra mã tiền tệ bị thiếu hoặc trùng.`
              );

            }

            // ------------------------------------------
            // 8.8. Kiểm tra trường hợp cả hai giá bị thiếu
            // ------------------------------------------

            const invalidBuy = getInvalidValue(buyText);

            const invalidSell = getInvalidValue(sellText);

            if (!buyText && !sellText) {

              const invalidRaw = currencyLines
                .join(' ')
                .match(/\b(null|undefined|NaN)\b/i);

              if (invalidRaw) {

                reportFailure(
                  `${currencyContext}, dữ liệu tỷ giá ` +
                  `đang hiển thị ${invalidRaw[0]}.`
                );

              } else {

                reportFailure(
                  `${currencyContext} không tìm thấy ` +
                  `giá mua và giá bán.`
                );

              }

            } else if (
              invalidBuy !== null &&
              invalidSell !== null &&
              invalidBuy.toLowerCase() ===
              invalidSell.toLowerCase()
            ) {

              // ----------------------------------------
              // 8.9. Cả hai giá cùng bị null
              // undefined hoặc NaN
              // ----------------------------------------

              reportFailure(
                `${currencyContext}, giá mua và giá bán ` +
                `đang hiển thị ${invalidBuy}.`
              );

            } else {

              // ----------------------------------------
              // 8.10. Hàm kiểm tra từng giá trị tỷ giá
              // ----------------------------------------

              function validateCurrencyValue(
                field: string,
                text: string
              ): number | null {

                if (!text) {

                  reportFailure(
                    `${currencyContext} không hiển thị ` +
                    `${field}.`
                  );

                  return null;

                }

                const invalidValue = getInvalidValue(text);

                if (invalidValue !== null) {

                  reportFailure(
                    `${currencyContext}, ${field} ` +
                    `đang hiển thị ${invalidValue}.`
                  );

                  return null;

                }

                // Kiểm tra định dạng số

                if (!/^-?\d+(?:[.,]\d+)?$/.test(text)) {

                  reportFailure(
                    `${currencyContext}, ${field} ` +
                    `không đúng định dạng số. ` +
                    `Giá trị thực tế: ${text}.`
                  );

                  return null;

                }

                const value = Number(
                  text.replace(',', '.')
                );

                if (!Number.isFinite(value)) {

                  reportFailure(
                    `${currencyContext}, ${field} ` +
                    `không phải số hợp lệ. ` +
                    `Giá trị thực tế: ${text}.`
                  );

                  return null;

                }

                // Kiểm tra bằng 0

                if (value === 0) {

                  reportFailure(
                    `${currencyContext}, ${field} ` +
                    `đang hiển thị giá trị bằng 0.`
                  );

                  return null;

                }

                // Kiểm tra giá trị âm

                if (value < 0) {

                  reportFailure(
                    `${currencyContext}, ${field} ` +
                    `đang hiển thị giá trị âm (${value}).`
                  );

                  return null;

                }

                console.log(
                  `[PASS] ${currency} - ${field}: ${value}`
                );

                return value;

              }

              // ----------------------------------------
              // 8.11. Kiểm tra giá mua
              // ----------------------------------------

              const buy = validateCurrencyValue(
                'giá mua',
                buyText
              );

              // ----------------------------------------
              // 8.12. Kiểm tra giá bán
              // ----------------------------------------

              const sell = validateCurrencyValue(
                'giá bán',
                sellText
              );

              // ----------------------------------------
              // 8.13. Giá mua không được lớn hơn giá bán
              // ----------------------------------------

              if (
                buy !== null &&
                sell !== null &&
                buy > sell
              ) {

                reportFailure(
                  `${currencyContext} có giá mua (${buy}) ` +
                  `lớn hơn giá bán (${sell}).`
                );

              }

            }

            // ------------------------------------------
            // 8.14. Tổng kết từng loại tiền tệ
            // ------------------------------------------

            if (failureReasons.size === currencyErrors) {

              console.log(
                `[PASS] Dữ liệu tỷ giá ${currency} hợp lệ`
              );

            } else {

              console.log(
                `[FAIL] Dữ liệu tỷ giá ${currency} không hợp lệ`
              );

            }

          }

          // ----------------------------------------------
          // 8.15. Kiểm tra các mã tiền tệ bắt buộc
          // ----------------------------------------------

          for (const currency of REQUIRED_CURRENCIES) {

            if (!currencyMap.has(currency)) {

              reportFailure(
                `${prefix} không hiển thị ` +
                `mã tiền tệ ${currency}.`
              );

            }

          }

          totalCurrencies = currencyMap.size;

          console.log(
            '\nTổng số loại tiền tệ:',
            totalCurrencies
          );

          console.log(
            'Số bản ghi tỷ giá trùng đã bỏ qua:',
            duplicateCurrencies
          );

        }

      } catch (error) {

        // ==================================================
        // 9. XỬ LÝ LỖI NGOÀI DỰ KIẾN
        // ==================================================

        const message = error instanceof Error
          ? error.message.split('\n')[0]
          : String(error);

        reportFailure(
          `${prefix} không thể hoàn thành kiểm tra. ` +
          `Lỗi automation: ${message}`
        );

      } finally {

        // ==================================================
        // 10. TỔNG KẾT TỪNG KHU VỰC
        // Luôn thực hiện kể cả khi có return hoặc lỗi
        // ==================================================

        const sectionErrorCount =
          failureReasons.size - errorsBefore;

        if (sectionErrorCount === 0) {

          passedSections++;

          sectionResults.push({
            name: sectionName,
            status: 'PASS',
            errors: 0
          });

          console.log(
            `\n[PASS] ${sectionName}: ` +
            `Giao diện và dữ liệu hợp lệ`
          );

        } else {

          failedSections++;

          sectionResults.push({
            name: sectionName,
            status: 'FAIL',
            errors: sectionErrorCount
          });

          console.log(
            `\n[FAIL] ${sectionName}: ` +
            `Phát hiện ${sectionErrorCount} lỗi`
          );

        }

      }

    });

  }

  // ==================================================
  // 11. TỔNG KẾT TOÀN BỘ TRANG HOME
  // ==================================================

  console.log('\n========================================');
  console.log('TC02 - TỔNG KẾT KIỂM TRA HOME');
  console.log('========================================');

  console.log('\n--- KẾT QUẢ TỪNG KHU VỰC ---');

  for (const result of sectionResults) {

    console.log(
      `[${result.status}] ${result.name}` +
      ` - Số lỗi: ${result.errors}`
    );

  }

  console.log('\n----------------------------------------');

  console.log(
    'Tổng số khu vực kiểm tra:',
    sections.length
  );

  console.log(
    'Số khu vực PASS:',
    passedSections
  );

  console.log(
    'Số khu vực FAIL:',
    failedSections
  );

  console.log('----------------------------------------');

  console.log(
    'Tổng lượt bài viết kiểm tra:',
    totalArticles
  );

  console.log(
    'Số bài viết quá 7 ngày:',
    oldArticles
  );

  console.log(
    'Tổng số trận đấu:',
    totalMatches
  );

  console.log(
    'Tổng số loại tiền tệ:',
    totalCurrencies
  );

  console.log(
    'Số bản ghi tỷ giá trùng đã bỏ qua:',
    duplicateCurrencies
  );

  console.log('----------------------------------------');

  console.log(
    'Tổng số assertion lỗi:',
    test.info().errors.length
  );

  console.log(
    'Tổng số nguyên nhân FAIL:',
    failureReasons.size
  );

  // ==================================================
  // 12. DANH SÁCH NGUYÊN NHÂN FAIL
  // ==================================================

  if (failureReasons.size > 0) {

    console.log('\n========================================');
    console.log('DANH SÁCH NGUYÊN NHÂN FAIL');
    console.log('========================================');

    let index = 1;

    for (const reason of failureReasons) {

      console.log(`${index}. ${reason}`);

      index++;

    }

    // Đính kèm nguyên nhân lỗi vào Playwright Report

    await test.info().attach('TC02 - Danh sách lỗi Home', {

      body: Buffer.from(
        Array.from(failureReasons)
          .map((reason, i) => `${i + 1}. ${reason}`)
          .join('\n'),
        'utf-8'
      ),

      contentType: 'text/plain'

    });

  }

  // ==================================================
  // 13. KẾT QUẢ CUỐI CÙNG
  // ==================================================

  console.log('\n========================================');

  if (test.info().errors.length === 0) {

    console.log('TC02 - KẾT QUẢ: PASS');

    console.log(
      'GIAO DIỆN VÀ DỮ LIỆU HOME HỢP LỆ'
    );

  } else {

    console.log('TC02 - KẾT QUẢ: FAIL');

    console.log(
      'PHÁT HIỆN LỖI TRÊN TRANG HOME'
    );

  }

  console.log('========================================\n');

});