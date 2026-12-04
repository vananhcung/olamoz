
import { test, expect } from '@playwright/test';

test('TC01 - Kiểm tra đăng nhập bằng số điện thoại và OTP', async ({ page }) => {

  test.setTimeout(90000);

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

    await sendOTP.click();

    console.log('[PASS] Nhấn Enviar OTP thành công');

    const otpInputs = page.locator('input[maxlength="1"]:visible');

    await expect(otpInputs).toHaveCount(6);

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
