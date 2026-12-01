// ============================================================================
// HACKATHON BACKEND CONFIGURATION
// ============================================================================
//
// 1. OUT-OF-THE-BOX LOCAL TESTING (DEMO MODE):
//    No setup required! If SCRIPT_URL remains 'PASTE_WEB_APP_URL_HERE', the site
//    automatically runs in DEMO MODE using browser storage. All features
//    (user signup, login, team registration, admin portal, CSV export) work immediately.
//
// 2. CONNECTING YOUR REAL GOOGLE SHEETS BACKEND (LIVE MODE):
//    - Open Google Sheet -> Extensions -> Apps Script
//    - Paste Code.gs, set Script Properties (ADMIN_USER, ADMIN_PASSWORD)
//    - Click Deploy -> New deployment -> Web app (Access: Anyone)
//    - Paste the Web App URL below:
//
// ============================================================================

window.HACKATHON_CONFIG = {
  // Deployed Google Apps Script Web App URL:
  SCRIPT_URL: 'https://script.google.com/macros/s/AKfycbwfsZndHHU2vlYnTyHEo2N8zzN4m2I0q36Ti-pRIohDaLvkr6BgjThde5dTt5cSoJr3/exec',

  // Set to true to force Demo Mode (browser localStorage), or false to force Live Mode
  // If left null, Demo Mode is automatically enabled when SCRIPT_URL is unconfigured.
  DEMO_MODE: null
};
