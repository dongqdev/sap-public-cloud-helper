# HAKU Extension for SAP S/4HANA Cloud

> **HAKU Extension** is an unofficial Chrome extension for developers and consultants working with SAP S/4HANA Cloud (Public Edition). It handles tenant management, Fiori business role and custom catalog extension automation, and session cookie cleanup, all from one popup.

This project is not affiliated with or endorsed by SAP SE.

---

[Chrome Web Store](https://chromewebstore.google.com/detail/ibamkelimcpdpdmkmhdbiplnfijgjhph) · [Product page](https://blog.dongqdev.com/sap-public-cloud-helper/) · [HAKU family](https://saph-web.dongqdev.com/product/extension)

The store listing may still use the previous name, SAP Public Cloud Helper. Screenshots below show the source version.

## Design system

For UI changes, follow the [component guide](docs/design-system.md). Open [the local preview](docs/design-system.html) in a browser after cloning the repository. It uses the same CSS as the extension.

## Key Features

- **Home**: check the active tenant and open the same Fiori intent in another registered environment of the same company. The three most recently launched saved intents stay in local Chrome storage. Until then Home shows your first shortcuts.

- **Dynamic bookmarks**: save the current Fiori app from the popup, then open the same intent on any saved tenant. Record paths and parameters are omitted when capturing a tab.
- **Fiori app groups**: Start with IAM, ABAP / CDS, Software Collection and Communication. Create folders in Settings and assign shortcuts to them. Expand or collapse each folder in the popup. Searches include collapsed apps. Deleting a folder moves its apps to Ungrouped.
- **Shortcut search**: find apps by name or hash and edit them in Settings.
- **Sharing**: export apps, tenants or both as JSON. Import previews the counts and merges by tenant ID or app hash.
- **Languages**: choose one of 53 Chrome locales under Settings or follow the browser language. The extension UI language is independent of the SAP system language.

### 1. Multi-tenant management and one-click jump

- **Tenant registry**: save a 6-digit S/4HANA Cloud tenant number (e.g. `my400000`) together with an alias and environment tag (DEV, TEST, PROD).
- **One-click Launchpad jump**: open any registered tenant's Fiori Launchpad home directly.
- **`-api` endpoint copy**: copy the dedicated `-api` address (`https://my400000-api.s4hana.cloud.sap/...`) used for OData and proxy binding to the clipboard in one click.

### 2. Fiori UI5 automation

- **Custom Catalog Extension automation**:
  - Enter a deployed application name (e.g. `ZUMRCO0030`) and it's expanded to the IAM App ID format (`YY1_ZUMRCO0030_UI5R`), then opens the matching maintenance page directly.
  - Enter a comma-separated list of role IDs (e.g. `SAP_CORE_BC_EXT_CBO,SAP_CORE_BC_EXT_UI`) and each one is searched and selected individually via forced magnifier clicks, avoiding the dialog closing on Enter.
  - After the roles are added, it selects all rows in the main table, confirms the **Publish** action and the follow-up confirmation dialog, and refreshes the page.
- **Maintain Business Roles automation**:
  - Enter a role ID and description, and it creates the role, links it to the role catalog, sets write access to Unrestricted, and opens the business user mapping dialog automatically.

### 3. Custom Fiori app shortcuts

- **Tile grid**: frequently used standard Fiori apps (Maintain Business Roles, Custom CDS Views, ABAP Runtime Errors, View Browser, etc.) laid out as a two-column tile grid.
- **Click to jump**: click a tile directly to navigate the active tab or open a new tab, without a separate "go" button.

### 4. One-click session/cookie reset

- When switching tenants or a session gets stuck, clears cookies tied to the relevant domains (`.s4hana.cloud.sap`, `.sap.com`, `.oncnd.sap`, etc.) instead of waiting for a session timeout, so a page refresh starts a clean session immediately.

### 5. Account info at a glance

- Adds the current user's name and email to the Fiori Launchpad's top system info bar, so you always know which account you're logged into when switching between tenants.
- Adds an info icon next to it; clicking it opens SAP's own "About" dialog from the profile menu directly, without navigating there manually.

---

## Navigation and appearance

The center Home button uses [liquidGL 3.0.0](https://github.com/naughtyduk/liquidGL/tree/88f681ab7035fd55b04f63edff1841e32c4199e9) by NaughtyDuk ([license](popup/vendor/liquidGL.LICENSE)). Only the bottom navigation is sampled. The renderer is packaged with the extension. High contrast, reduced motion and reduced transparency use the standard button. The theme also colors the HAKU mark in the popup, settings and toolbar.

## Screenshots

| Home                               | Apps                                     | Tenants                                  | Automation                                     |
| ---------------------------------- | ---------------------------------------- | ---------------------------------------- | ---------------------------------------------- |
| ![Home](images/haku-jade-home.png) | ![Fiori apps](images/haku-jade-apps.png) | ![Tenants](images/haku-jade-tenants.png) | ![Automation](images/haku-jade-automation.png) |

## Installation

### Load unpacked (developer mode)

1. Download the latest `sap-public-cloud-helper.zip` from [GitHub Releases](https://github.com/dongqdev/sap-public-cloud-helper/releases) and unzip it, or clone the repo:
   ```bash
   git clone https://github.com/dongqdev/sap-public-cloud-helper.git
   ```
2. Open Chrome and go to `chrome://extensions/`.
3. Turn on **Developer mode** in the top right.
4. Click **Load unpacked** in the top left.
5. Select the unzipped project folder (`sap-public-cloud-helper`) to finish installing.

---

## Tech Stack

- **Platform**: Chrome Extension Manifest V3
- **Frontend**: Vanilla HTML5, Vanilla CSS3 (dark theme, CSS Grid), JavaScript (ES6+)
- **API integration**: Chrome Storage API (`chrome.storage.sync`), Scripting API (`chrome.scripting.executeScript`), Cookies API (`chrome.cookies.remove`)
- **Automation**: DOM query selectors and XPath, an event dispatch pipeline, and local busy-state detection (BusyIndicator polling)

---

## License

This project is licensed under the MIT License.

## Release version

Update the extension version in `manifest.json` only when publishing a release. Keep the current version for development changes and merges to main.

### SAP Fiori Apps Reference Library

Open **App library** beside your shortcuts to fetch the latest Public Cloud catalog from SAP. Search by English app name or App ID. Choose a launch intent if prompted, pick a folder and save. The entry is hidden in Korean. No API key or additional extension permission is required.

The popup fetches public release and app data without cookies. It searches locally, caches results on this device and refreshes them on first use after 24 hours. If SAP is unavailable, the last cached list is labeled as such. The catalog depends on SAP's library service and can change. Entries without a supported launch intent cannot be added. Actual access depends on tenant configuration and roles.

### Workspace and tools

Choose a palette and appearance under Settings. Jade is the default palette. The interface follows the device brightness until you choose light or dark. The popup and settings share preferences on the same browser profile. Start typing to filter shortcuts. Use the Fiori search button or Enter to run the search on the selected tenant.

On a registered launchpad, the company name appears inline after the SAP system and client ID. In Tools, open the same app in a different registered environment or copy its link. Only the launch intent is retained. Record paths and query parameters are dropped, so apps requiring parameters may need further input. Check the target tenant number before sharing.

App ID lookup matches the current intent against SAP's public app data. Select a match to inspect related business catalogs for the latest Public Cloud release. These associations do not verify user authorizations. CDS View search uses the [SAP Cloudification Repository](https://github.com/SAP/abap-atc-cr-cv-s4hc) public Cloud ERP metadata. Search by technical name or component, then open the selected view in View Browser. Cloud Released reflects the SAP public release state, independent of tenant authorizations. This does not query custom views in your tenant. Public data is loaded on demand, cached locally for 24 hours, and searched on device.
