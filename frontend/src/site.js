// 網站名稱與預設介紹，導覽列、分頁標題都從這裡拿
export const SITE_NAME = '股識';
export const SITE_DESCRIPTION =
  '每天收盤後整理台股排行，把學到的股市名詞寫成白話。一個新手的台股學習筆記，非投資建議。';

/** 設定瀏覽器分頁標題和網頁介紹；沒給就用網站預設 */
export function setPageMeta(title, description) {
  document.title = title || SITE_NAME;
  document
    .querySelector('meta[name="description"]')
    ?.setAttribute('content', description || SITE_DESCRIPTION);
}
