
import { test, expect } from '@playwright/test';

test('TC02 - Kiểm tra giao diện và dữ liệu Home', async ({ page }) => {

  test.setTimeout(120000);

  // ==========================================
  // 1. CẤU HÌNH KIỂM THỬ
  // ==========================================

  const website = 'http://olamoz.co.mz/';
  const MAX_DAYS = 7;

  const sections = [
    'Notícias quentes',
    'Últimas notícias',
    'Futebol',
    'Tempo',
    'Taxa de câmbio'
  ];

  let totalArticles = 0;
  let oldArticles = 0;
  let totalMatches = 0;
  let totalCurrencies = 0;
  let passedSections = 0;
  let failedSections = 0;

  console.log('\n===== KIỂM TRA TRANG HOME =====');

  // ==========================================
  // 2. TRUY CẬP WEBSITE
  // ==========================================

  await test.step('Truy cập website', async () => {

    const response = await page.goto(website);

    expect(response?.ok(), 'Website không truy cập được')
      .toBeTruthy();

    await expect(page).toHaveURL(/olamoz\.co\.mz/);

    console.log('[PASS] Truy cập website thành công');

  });

  // ==========================================
  // 3. KIỂM TRA GIAO DIỆN VÀ DỮ LIỆU
  // ==========================================

  for (const name of sections) {

    await test.step(`Kiểm tra ${name}`, async () => {

      console.log(`\n===== KIỂM TRA ${name.toUpperCase()} =====`);

      const errorsBefore = test.info().errors.length;

      // 3.1. Kiểm tra hiển thị tiêu đề
      await expect.soft(
        page.getByText(name, { exact: true }).first(),
        `${name}: Không hiển thị tiêu đề`
      ).toBeVisible();

      // 3.2. Lấy vùng chứa dữ liệu
      const section = page.locator('div')
        .filter({ hasText: name })
        .filter({ hasText: /\d/ })
        .last();

      await expect.soft(
        section,
        `${name}: Không hiển thị dữ liệu`
      ).toBeVisible();

      // Nếu không có dữ liệu, chuyển sang mục tiếp theo
      if (!(await section.isVisible())) {

        failedSections++;

        console.log(`[FAIL] ${name}: Không tìm thấy dữ liệu`);

        return;

      }

      // 3.3. Lấy nội dung
      const data = await section.innerText();

      // Tách dữ liệu thành từng dòng
      const lines = data
        .split('\n')
        .map(line => line.trim())
        .filter(line => line !== '');

      // 3.4. Kiểm tra dữ liệu chung
      expect.soft(
        data.replace(name, '').trim(),
        `${name}: Dữ liệu rỗng`
      ).not.toBe('');

      expect.soft(
        data,
        `${name}: Chứa null, undefined hoặc NaN`
      ).not.toMatch(/\b(null|undefined|NaN)\b/i);

      // ======================================
      // 4. KIỂM TRA TIN NÓNG VÀ TIN MỚI NHẤT
      // ======================================

      if (
        name === 'Notícias quentes' ||
        name === 'Últimas notícias'
      ) {

        const articles = section.locator('article:visible');

        await expect.soft(
          articles.first(),
          `${name}: Không có bài viết`
        ).toBeVisible();

        const articleCount = await articles.count();

        totalArticles += articleCount;

        console.log('Tổng số bài viết:', articleCount);

        for (let i = 0; i < articleCount; i++) {

          const article = articles.nth(i);

          const articleData = await article.innerText();

          const articleLines = articleData
            .split('\n')
            .map(line => line.trim())
            .filter(line => line !== '');

          const title = articleLines[0] || '';
          const category = articleLines[1] || '';
          const sourceAndTime = articleLines[2] || '';

          console.log(`\n--- BÀI VIẾT ${i + 1} ---`);
          console.log('Tiêu đề:', title);
          console.log('Danh mục:', category);
          console.log('Nguồn và thời gian:', sourceAndTime);

          const articleErrors = test.info().errors.length;

          // Kiểm tra tiêu đề
          expect.soft(
            title,
            `${name} - Bài ${i + 1}: Thiếu tiêu đề`
          ).not.toBe('');

          // Kiểm tra danh mục
          expect.soft(
            category,
            `${title}: Thiếu danh mục`
          ).not.toBe('');

          // Kiểm tra nguồn và thời gian
          expect.soft(
            sourceAndTime,
            `${title}: Thiếu nguồn tin hoặc thời gian`
          ).not.toBe('');

          // Tìm thời gian đăng bài
          // Ví dụ: 3 dia atrás, 2 horas atrás
          const time = sourceAndTime.match(
            /(\d+)\s*(segundos?|minutos?|horas?|dias?|semanas?|m[eê]s|meses|anos?)\s+atr[aá]s/i
          );

          expect.soft(
            time,
            `${title}: Không tìm thấy thời gian đăng bài`
          ).not.toBeNull();

          if (time) {

            const value = Number(time[1]);
            const unit = time[2].toLowerCase();

            // Tách tên nguồn tin khỏi thời gian
            const source = sourceAndTime
              .replace(time[0], '')
              .trim();

            expect.soft(
              source,
              `${title}: Thiếu tên nguồn tin`
            ).not.toBe('');

            let days = 0;

            // Quy đổi thời gian về số ngày
            if (unit.startsWith('segundo')) {
              days = value / 86400;
            } else if (unit.startsWith('minuto')) {
              days = value / 1440;
            } else if (unit.startsWith('hora')) {
              days = value / 24;
            } else if (unit.startsWith('dia')) {
              days = value;
            } else if (unit.startsWith('semana')) {
              days = value * 7;
            } else if (unit.startsWith('m')) {
              days = value * 30;
            } else if (unit.startsWith('ano')) {
              days = value * 365;
            }

            console.log('Nguồn tin:', source);
            console.log('Thời gian đăng:', time[0]);
            console.log('Số ngày:', days.toFixed(2));

            // Kiểm tra bài viết không quá 7 ngày
            expect.soft(
              days,
              `${title}: Bài viết đã quá ${MAX_DAYS} ngày`
            ).toBeLessThanOrEqual(MAX_DAYS);

            if (days > MAX_DAYS) {

              oldArticles++;

              console.log(
                `[FAIL] Bài viết đã quá ${MAX_DAYS} ngày`
              );

            }

          }

          if (test.info().errors.length === articleErrors) {
            console.log('[PASS] Dữ liệu bài viết hợp lệ');
          } else {
            console.log('[FAIL] Dữ liệu bài viết không hợp lệ');
          }

        }

      }

      // ======================================
      // 5. KIỂM TRA DỮ LIỆU BÓNG ĐÁ
      // ======================================

      if (name === 'Futebol') {

        console.log(data);

        // Tìm vị trí VS để xác định từng trận đấu
        const matchIndexes: number[] = [];

        for (let i = 0; i < lines.length; i++) {

          if (lines[i].toUpperCase() === 'VS') {
            matchIndexes.push(i);
          }

        }

        totalMatches = matchIndexes.length;

        expect.soft(
          totalMatches,
          'Futebol: Không có trận đấu'
        ).toBeGreaterThan(0);

        console.log('Tổng số trận đấu:', totalMatches);

        for (let i = 0; i < matchIndexes.length; i++) {

          const index = matchIndexes[i];

          const matchTime = lines[index - 3] || '';
          const matchDate = lines[index - 2] || '';

          const team1 = lines[index - 1] || '';
          const team2 = lines[index + 1] || '';

          const score1 = lines[index + 2] || '';
          const separator = lines[index + 3] || '';
          const score2 = lines[index + 4] || '';

          const matchErrors = test.info().errors.length;

          console.log(`\n--- TRẬN ĐẤU ${i + 1} ---`);
          console.log('Ngày:', matchDate);
          console.log('Giờ:', matchTime);
          console.log(`${team1} VS ${team2}`);
          console.log(`Tỷ số: ${score1} - ${score2}`);

          // Kiểm tra tên đội bóng
          expect.soft(
            team1,
            `Trận ${i + 1}: Thiếu đội bóng thứ nhất`
          ).not.toBe('');

          expect.soft(
            team2,
            `Trận ${i + 1}: Thiếu đội bóng thứ hai`
          ).not.toBe('');

          expect.soft(
            team1,
            `Trận ${i + 1}: Hai đội bóng bị trùng`
          ).not.toBe(team2);

          // Kiểm tra giờ thi đấu
          expect.soft(
            matchTime,
            `Trận ${i + 1}: Giờ không hợp lệ`
          ).toMatch(/^([01]\d|2[0-3]):[0-5]\d$/);

          // Kiểm tra định dạng ngày thi đấu
          expect.soft(
            matchDate,
            `Trận ${i + 1}: Ngày không hợp lệ`
          ).toMatch(/^(0?[1-9]|[12]\d|3[01])\/(0?[1-9]|1[0-2])$/);

          // Kiểm tra tỷ số
          expect.soft(
            score1,
            `Trận ${i + 1}: Tỷ số đội 1 không hợp lệ`
          ).toMatch(/^\d+$/);

          expect.soft(
            score2,
            `Trận ${i + 1}: Tỷ số đội 2 không hợp lệ`
          ).toMatch(/^\d+$/);

          expect.soft(
            separator,
            `Trận ${i + 1}: Sai định dạng tỷ số`
          ).toBe('-');

          if (test.info().errors.length === matchErrors) {
            console.log('[PASS] Dữ liệu trận đấu hợp lệ');
          } else {
            console.log('[FAIL] Dữ liệu trận đấu không hợp lệ');
          }

        }

      }

      // ======================================
      // 6. KIỂM TRA DỮ LIỆU THỜI TIẾT
      // ======================================

      if (name === 'Tempo') {

        console.log(data);

        // Tìm nhiệt độ, ví dụ: 30°
        const temperature = data.match(
          /(-?\d+(?:[.,]\d+)?)\s*°/
        );

        expect.soft(
          temperature,
          'Tempo: Không tìm thấy nhiệt độ hợp lệ'
        ).not.toBeNull();

        if (temperature) {

          const value = Number(
            temperature[1].replace(',', '.')
          );

          console.log('Nhiệt độ:', value + '°C');

          expect.soft(
            Number.isFinite(value),
            'Tempo: Nhiệt độ không phải số hợp lệ'
          ).toBeTruthy();

          // Ngưỡng nhiệt độ kiểm tra cơ bản
          expect.soft(
            value,
            'Tempo: Nhiệt độ quá thấp'
          ).toBeGreaterThanOrEqual(-50);

          expect.soft(
            value,
            'Tempo: Nhiệt độ quá cao'
          ).toBeLessThanOrEqual(60);

        }

        // Kiểm tra ngày tháng tiếng Bồ Đào Nha
        expect.soft(
          data,
          'Tempo: Thiếu ngày tháng'
        ).toMatch(
          /\b\d{1,2}\s+(?:de\s+)?(?:janeiro|fevereiro|março|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro)\b/i
        );

        // Kiểm tra khu vực thời tiết
        expect.soft(
          data,
          'Tempo: Thiếu khu vực Africa/Maputo'
        ).toContain('Africa/Maputo');

      }

      // ======================================
      // 7. KIỂM TRA DỮ LIỆU TỶ GIÁ
      // ======================================

      if (name === 'Taxa de câmbio') {

        console.log(data);

        const currencies = new Set<string>();

        for (let i = 0; i < lines.length; i++) {

          // Mã tiền tệ gồm 3 chữ cái
          // Ví dụ: USD, EUR, GBP
          if (/^[A-Z]{3}$/.test(lines[i])) {

            const currency = lines[i];

            const buyText = lines[i + 1] || '';
            const sellText = lines[i + 2] || '';

            const currencyErrors = test.info().errors.length;

            console.log(`\n--- TIỀN TỆ: ${currency} ---`);
            console.log(buyText);
            console.log(sellText);

            // Kiểm tra định dạng giá mua
            expect.soft(
              buyText,
              `${currency}: Giá mua không hợp lệ`
            ).toMatch(/^Compra\s+\d+(?:[.,]\d+)?$/i);

            // Kiểm tra định dạng giá bán
            expect.soft(
              sellText,
              `${currency}: Giá bán không hợp lệ`
            ).toMatch(/^Venda\s+\d+(?:[.,]\d+)?$/i);

            const buy = Number(
              buyText.replace(/Compra/i, '')
                .trim()
                .replace(',', '.')
            );

            const sell = Number(
              sellText.replace(/Venda/i, '')
                .trim()
                .replace(',', '.')
            );

            // Kiểm tra giá mua là số dương
            expect.soft(
              buy,
              `${currency}: Giá mua phải lớn hơn 0`
            ).toBeGreaterThan(0);

            // Kiểm tra giá bán là số dương
            expect.soft(
              sell,
              `${currency}: Giá bán phải lớn hơn 0`
            ).toBeGreaterThan(0);

            // Giá mua không lớn hơn giá bán
            expect.soft(
              buy,
              `${currency}: Giá mua lớn hơn giá bán`
            ).toBeLessThanOrEqual(sell);

            // Chỉ đếm mỗi loại tiền tệ một lần
            currencies.add(currency);

            if (
              test.info().errors.length === currencyErrors
            ) {
              console.log('[PASS] Dữ liệu tỷ giá hợp lệ');
            } else {
              console.log('[FAIL] Dữ liệu tỷ giá không hợp lệ');
            }

          }

        }

        totalCurrencies = currencies.size;

        expect.soft(
          totalCurrencies,
          'Không có dữ liệu tỷ giá'
        ).toBeGreaterThan(0);

        console.log(
          '\nTổng số loại tiền tệ:',
          totalCurrencies
        );

      }

      // ======================================
      // 8. TỔNG KẾT TỪNG MỤC
      // ======================================

      if (test.info().errors.length === errorsBefore) {

        passedSections++;

        console.log(
          `\n[PASS] ${name}: Giao diện và dữ liệu hợp lệ`
        );

      } else {

        failedSections++;

        console.log(
          `\n[FAIL] ${name}: Phát hiện dữ liệu không hợp lệ`
        );

      }

    });

  }

  // ==========================================
  // 9. TỔNG KẾT TOÀN BỘ TRANG HOME
  // ==========================================

  const totalErrors = test.info().errors.length;

  console.log('\n================================');
  console.log('TỔNG KẾT KIỂM TRA HOME');
  console.log('================================');

  console.log('Tổng số mục kiểm tra:', sections.length);
  console.log('Số mục PASS:', passedSections);
  console.log('Số mục FAIL:', failedSections);

  console.log('--------------------------------');

  console.log('Tổng lượt bài viết kiểm tra:', totalArticles);
  console.log('Bài viết quá 7 ngày:', oldArticles);
  console.log('Tổng số trận đấu:', totalMatches);
  console.log('Tổng số loại tiền tệ:', totalCurrencies);

  console.log('--------------------------------');

  console.log('Tổng số lỗi:', totalErrors);

  if (totalErrors === 0) {

    console.log('TC02 - KẾT QUẢ: PASS');
    console.log('GIAO DIỆN VÀ DỮ LIỆU HOME HỢP LỆ');

  } else {

    console.log('TC02 - KẾT QUẢ: FAIL');
    console.log('PHÁT HIỆN LỖI TRÊN TRANG HOME');

  }

  console.log('================================\n');

});
