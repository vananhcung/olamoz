
import { test, expect } from '@playwright/test';

test('TC01 - Kiểm tra đăng nhập bằng số điện thoại và OTP', async ({ page }) => {

  test.setTimeout(120000);

  // 1. DỮ LIỆU KIỂM THỬ
  const website = 'http://olamoz.co.mz/';
  const phone = '873297810';
  const otp = '546221';

  console.log('\n===== KIỂM TRA ĐĂNG NHẬP =====');

  // 2. TRUY CẬP WEBSITE
  await test.step('Truy cập website', async () => {

    await page.goto(website);

    await expect(page).toHaveURL(/olamoz\.co\.mz/);

    console.log('[PASS] Truy cập website thành công');

  });

  // 3. MỞ MÀN HÌNH ĐĂNG NHẬP
  await test.step('Mở màn hình đăng nhập', async () => {

    await page.locator('#profile-dropdown').click();

    await page.getByRole('link', {
  name: 'Entrar',
  exact: true
}).click();

// Chờ màn hình đăng nhập tải hoàn tất
await page.waitForLoadState('load', {
  timeout: 30000
});

// Chờ JavaScript jQuery tải hoàn tất
await page.waitForFunction(
  () => typeof (window as any).jQuery === 'function',
  undefined,
  { timeout: 30000 }
);

console.log('[PASS] Màn hình đăng nhập đã tải hoàn tất');

    await expect(page.getByRole('textbox', {
      name: 'Digite seu número de telefone'
    })).toBeVisible();

    console.log('[PASS] Hiển thị màn hình đăng nhập');

  });

  // 4. NHẬP SỐ ĐIỆN THOẠI
  await test.step('Nhập số điện thoại', async () => {

    const phoneInput = page.getByRole('textbox', {
      name: 'Digite seu número de telefone'
    });

    await phoneInput.fill(phone);

    await expect(phoneInput).toHaveValue(phone);

    console.log('[PASS] Nhập số điện thoại thành công');

  });

  // 5. GỬI MÃ OTP
  await test.step('Gửi mã OTP', async () => {

    const sendOTP = page.getByRole('button', {
      name: 'Enviar OTP',
      exact: true
    });

    await expect(sendOTP).toBeVisible();
    await expect(sendOTP).toBeEnabled();

   // Theo dõi request gửi đi sau khi nhấn nút OTP
page.on('request', request => {
  if (request.method() === 'POST') {
    console.log('[REQUEST] POST:', new URL(request.url()).pathname);
  }
});

// Kiểm tra phản hồi từ máy chủ
page.on('response', response => {
  if (response.request().method() === 'POST') {
    console.log('[RESPONSE] HTTP:', response.status());
    console.log('[RESPONSE] URL:', new URL(response.url()).pathname);
  }
});

// Theo dõi request thất bại
page.on('requestfailed', request => {
  console.log(
    '[REQUEST FAILED]',
    new URL(request.url()).pathname,
    request.failure()?.errorText
  );
});

// Theo dõi lỗi JavaScript
page.on('pageerror', error => {
  console.log('[JAVASCRIPT ERROR]', error.name);
});

// Nhấn nút gửi OTP
console.log('[INFO] Bắt đầu gửi OTP');

await sendOTP.click();

console.log('[INFO] Đã nhấn nút Enviar OTP');

    console.log('[PASS] Nhấn Enviar OTP thành công');

    const otpInputs = page.locator('input[maxlength="1"]:visible');

  // Chờ hiển thị đầy đủ 6 ô nhập OTP
await expect(
  otpInputs,
  '[TEST_DETAIL] Không hiển thị đầy đủ 6 ô nhập OTP'
).toHaveCount(6, {
  timeout: 30000
});

    console.log('[PASS] Hiển thị đầy đủ 6 ô nhập OTP');

  });

  // 6. NHẬP MÃ OTP
  await test.step('Nhập mã OTP', async () => {

    const otpInputs = page.locator('input[maxlength="1"]:visible');

    expect(otp, 'OTP phải có 6 chữ số').toMatch(/^\d{6}$/);

    // Nhập lần lượt 6 chữ số OTP
    for (let i = 0; i < 6; i++) {

      await otpInputs.nth(i).click();

      await otpInputs.nth(i).fill('');

      await otpInputs.nth(i).pressSequentially(
        otp[i],
        { delay: 150 }
      );

      // Kiểm tra 5 ô đầu tiên
      // Ô cuối có thể tự động chuyển về Home
      if (i < 5) {
        await expect(otpInputs.nth(i)).toHaveValue(otp[i]);
      }

      console.log(`Đã nhập OTP ô thứ ${i + 1}`);

    }

    console.log('[PASS] Đã nhập đầy đủ 6 chữ số OTP');

  });

  // 7. KIỂM TRA ĐĂNG NHẬP THÀNH CÔNG
  await test.step('Kiểm tra kết quả đăng nhập', async () => {

    // Kiểm tra tự động quay về Home
    await expect(page).toHaveURL(
      /^https?:\/\/olamoz\.co\.mz\/(?:;jsessionid=[^/?#]+)?(?:[?#].*)?$/,
      { timeout: 30000 }
    );

    console.log('[PASS] Hệ thống tự động quay về Home');

    // Kiểm tra không còn màn hình nhập OTP
    await expect(
      page.locator('input[maxlength="1"]:visible')
    ).toHaveCount(0);

    console.log('[PASS] Không còn màn hình nhập OTP');

    // Kiểm tra danh sách bài viết
    await expect(
      page.locator(
        '.row.highlight article:visible, .row.post-list article:visible'
      ).first()
    ).toBeVisible();

    console.log('[PASS] Hiển thị danh sách bài viết');

    // Kiểm tra trạng thái tài khoản
    await page.locator('#profile-dropdown').click();

    await expect(page.getByRole('link', {
      name: 'Entrar',
      exact: true
    })).toBeHidden();

    console.log('[PASS] Tài khoản đã đăng nhập');

  });

  // 8. TỔNG KẾT
  console.log('\n================================');
  console.log('TC01 - KẾT QUẢ: PASS');
  console.log('ĐĂNG NHẬP THÀNH CÔNG');
  console.log('================================\n');

});
