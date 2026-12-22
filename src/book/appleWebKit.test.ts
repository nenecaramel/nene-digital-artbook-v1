import test from "node:test";
import assert from "node:assert/strict";
import { isAppleWebKit } from "./appleWebKit";

const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko)";

test("iPhone browsers count as WebKit even when they do not say Safari", () => {
  assert.ok(isAppleWebKit(`${IPHONE} Version/27.0 Mobile/15E148 Safari/604.1`));
  assert.ok(isAppleWebKit(`${IPHONE} Mobile/15E148 MicroMessenger/8.0.66(0x18004234) NetType/WIFI Language/zh_CN`));
  assert.ok(isAppleWebKit(`${IPHONE} Mobile/15E148 QQ/9.2.30.602 V1_IPH_SQ_9.2.30_1_APP_A Pixel/1206 NetType/WIFI`));
  assert.ok(isAppleWebKit(`${IPHONE} CriOS/140.0.0.0 Mobile/15E148 Safari/604.1`));
});

test("Chromium and Android WeChat keep the engine's default drawing", () => {
  assert.ok(!isAppleWebKit("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36"));
  assert.ok(!isAppleWebKit("Mozilla/5.0 (Linux; Android 15; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/130.0.0.0 Mobile Safari/537.36 XWEB/1300 MicroMessenger/8.0.60"));
  assert.ok(!isAppleWebKit("Mozilla/5.0 (Macintosh; rv:140.0) Gecko/20100101 Firefox/140.0"));
});
