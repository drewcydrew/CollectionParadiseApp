import { Platform } from "react-native";
import * as Print from "expo-print";

// A4 in points (72 per inch), as expected by expo-print.
const A4_WIDTH_PT = 595;
const A4_HEIGHT_PT = 842;

/**
 * Renders the HTML to a PDF and returns it as base64. Native only: on web,
 * expo-print prints the current page rather than the supplied HTML, so use
 * printPdfViaBrowser instead.
 */
export async function renderPdfBase64(html: string): Promise<string> {
  const result = await Print.printToFileAsync({
    html,
    width: A4_WIDTH_PT,
    height: A4_HEIGHT_PT,
    base64: true,
  });
  if (!result.base64) {
    throw new Error("PDF generation did not return any data.");
  }
  return result.base64;
}

/**
 * Opens the browser print dialog for the HTML, where the user can choose
 * "Save as PDF". Browsers cannot save a PDF file directly, so this is the
 * web equivalent of a PDF download.
 */
export function printPdfViaBrowser(html: string): void {
  if (Platform.OS !== "web" || typeof document === "undefined") {
    throw new Error("Browser printing is only available on web.");
  }

  const frame = document.createElement("iframe");
  frame.style.position = "fixed";
  frame.style.right = "0";
  frame.style.bottom = "0";
  frame.style.width = "0";
  frame.style.height = "0";
  frame.style.border = "0";
  frame.onload = () => {
    frame.contentWindow?.focus();
    frame.contentWindow?.print();
    setTimeout(() => frame.remove(), 1000);
  };
  frame.srcdoc = html;
  document.body.appendChild(frame);
}
