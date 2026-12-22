// One way to open a browser: an installed Chrome when CHROME names it, otherwise the
// bundled slim build, whose own flags only suit that build.
import slim from "@sparticuz/chromium";
import { chromium } from "playwright-core";

const drawing = ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"];

export async function openBrowser({ webgl = false } = {}) {
  if (process.env.CHROME) return chromium.launch({ executablePath: process.env.CHROME, args: ["--enable-unsafe-swiftshader"], headless: true });
  const args = webgl ? [...slim.args.filter((a) => !/gl|gpu|single-process/i.test(a)), ...drawing] : slim.args;
  return chromium.launch({ executablePath: await slim.executablePath(), args, headless: true });
}
