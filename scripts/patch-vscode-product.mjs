/**
 * Rebrands fetched VS Code as Circle Studio and disables Microsoft AI/telemetry.
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const VSCODE = path.join(ROOT, 'Studio', 'vendor', 'vscode');
const PRODUCT = path.join(VSCODE, 'resources', 'app', 'product.json');
const ICON_SRC = path.join(ROOT, 'Studio', 'icon.ico');
const ICON_DST = path.join(VSCODE, 'Code.ico');

function patchProduct() {
  if (!fs.existsSync(PRODUCT)) {
    console.warn('[patch-vscode] product.json not found — run studio:fetch-workbench first');
    return;
  }
  const product = JSON.parse(fs.readFileSync(PRODUCT, 'utf8'));

  product.nameShort = 'Circle Studio';
  product.nameLong = 'Circle Studio';
  product.applicationName = 'circle-studio';
  product.win32ShellNameShort = 'Circle Studio';
  product.win32NameVersion = 'Circle Studio';
  product.win32DirName = 'Circle Studio';
  product.win32SetupExeBasename = 'CircleStudioSetup';
  product.win32AppUserModelId = 'org.thecircleplatform.studio';
  product.dataFolderName = '.circle-studio';
  product.serverDataFolderName = '.circle-studio-server';
  product.urlProtocol = 'circle-studio';
  product.enableTelemetry = false;
  product.enableCrashReporter = false;
  product.aiConfig = { ariaKey: '' };

  delete product.defaultChatAgent;
  delete product.chatParticipantRegistry;

  if (product.extensionRecommendations) {
    for (const key of Object.keys(product.extensionRecommendations)) {
      if (/copilot/i.test(key)) delete product.extensionRecommendations[key];
    }
  }
  if (Array.isArray(product.languageExtensionTips)) {
    product.languageExtensionTips = product.languageExtensionTips.filter((id) => !/copilot/i.test(id));
  }
  if (product.extensionEnabledApiProposals) {
    for (const key of Object.keys(product.extensionEnabledApiProposals)) {
      if (/copilot/i.test(key)) delete product.extensionEnabledApiProposals[key];
    }
  }

  product.serverGreeting = ['Circle Studio'];
  product.serverLicense = [
    '*',
    '* Circle Studio Editor',
    '*',
    '* Powered by VS Code open-source components.',
    '*',
  ];
  product.serverLicensePrompt = '';

  fs.writeFileSync(PRODUCT, JSON.stringify(product, null, '\t') + '\n', 'utf8');
  console.log('[patch-vscode] product.json rebranded');
}

function patchIcon() {
  if (fs.existsSync(ICON_SRC) && fs.existsSync(path.dirname(ICON_DST))) {
    fs.copyFileSync(ICON_SRC, ICON_DST);
    console.log('[patch-vscode] Code.ico replaced');
  }
}

patchProduct();
patchIcon();
