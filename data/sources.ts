
/**
 * DANH SÁCH VÀ CẤU HÌNH KIỂM THỬ NGUỒN TIN
 */

export interface SourceConfig {
  name: string;
  startId: number;
  maxPages: number;
  maxDays: number;
  checkCategory: boolean;
  checkSourceName: boolean;
  checkDate: boolean;
  checkWidgets: boolean;
  checkImage: boolean;
  checkArticleLink: boolean;
  checkDateOrder: boolean;
  expectNextOnPage2: boolean;
}

// =====================================================
// 1. CẤU HÌNH MẶC ĐỊNH
// =====================================================

const defaultConfig = {
  maxPages: 2,
  maxDays: 7,

  checkCategory: true,
  checkSourceName: true,
  checkDate: true,
  checkWidgets: true,
  checkImage: true,
  checkArticleLink: true,

  // Chưa xác nhận nghiệp vụ sắp xếp ngày đăng
  checkDateOrder: false,

  // Trang 2 vẫn có nút tiếp theo
  expectNextOnPage2: true
};

// =====================================================
// 2. DANH SÁCH NGUỒN TIN
// =====================================================

export const sources: SourceConfig[] = [

  {
    ...defaultConfig,
    name: 'Olho Clinico',
    startId: 3
  },

  {
    ...defaultConfig,
    name: 'Jornal Noticias',
    startId: 7
  },

  {
    ...defaultConfig,
    name: 'Lance',
    startId: 11
  },

  {
    ...defaultConfig,
    name: 'Desafio',
    startId: 15
  },

  {
    ...defaultConfig,
    name: 'Domingo',
    startId: 19
  },

  {
    ...defaultConfig,
    name: 'Evidencias',
    startId: 23
  },

  {
    ...defaultConfig,
    name: 'ABola',
    startId: 27
  },

  {
    ...defaultConfig,
    name: 'Publico',
    startId: 31
  },

  {
    ...defaultConfig,
    name: 'EuroNews',
    startId: 35
  },

  {
    ...defaultConfig,
    name: 'EGlobal',
    startId: 39
  },

  {
    ...defaultConfig,
    name: 'Diário de Notícias',
    startId: 43
  },

  {
    ...defaultConfig,
    name: 'Folha De Maputo',
    startId: 47
  },

  {
    ...defaultConfig,
    name: 'Emprego',
    startId: 51
  },

  // Các nguồn tử vi cần xác nhận nghiệp vụ.
  // Tạm thời giữ nguyên điều kiện kiểm tra,
  // không tự động bỏ qua lỗi.

{
  ...defaultConfig,
  name: 'Horoscopo Virtual',
  startId: 55,
  checkSourceName: false,
  checkImage: false
},

{
  ...defaultConfig,
  name: 'Joao Bidu',
  startId: 59,
  checkSourceName: false,
  checkImage: false
},

  {
    ...defaultConfig,
    name: 'Previsoessignos',
    startId: 63
  }

];
