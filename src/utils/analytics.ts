import { Platform } from "react-native";

const GOOGLE_ANALYTICS_ID = "G-B3P5739VNV";

type AnalyticsWindow = Window & {
  dataLayer?: unknown[];
  gtag?: (...args: unknown[]) => void;
};

let googleAnalyticsInitialized = false;

export function initializeGoogleAnalytics() {
  if (
    Platform.OS !== "web" ||
    typeof window === "undefined" ||
    typeof document === "undefined"
  ) {
    return;
  }
  if (googleAnalyticsInitialized) return;

  const analyticsWindow = window as AnalyticsWindow;
  analyticsWindow.dataLayer = analyticsWindow.dataLayer || [];
  // gtag.js only processes `arguments` objects, not arrays, so a rest-param arrow function won't work.
  analyticsWindow.gtag =
    analyticsWindow.gtag ||
    function gtag() {
      // eslint-disable-next-line prefer-rest-params
      analyticsWindow.dataLayer!.push(arguments);
    };

  analyticsWindow.gtag("js", new Date());
  analyticsWindow.gtag("config", GOOGLE_ANALYTICS_ID, {
    send_page_view: false,
  });

  const src = `https://www.googletagmanager.com/gtag/js?id=${GOOGLE_ANALYTICS_ID}`;
  if (!document.querySelector(`script[src="${src}"]`)) {
    const script = document.createElement("script");
    script.async = true;
    script.src = src;
    document.head.appendChild(script);
  }

  googleAnalyticsInitialized = true;
}

export function trackPageView(pageTitle: string) {
  if (Platform.OS !== "web" || typeof window === "undefined") return;
  initializeGoogleAnalytics();

  (window as AnalyticsWindow).gtag?.("event", "page_view", {
    page_path: `${window.location.pathname}${window.location.search}${window.location.hash}`,
    page_location: window.location.href,
    page_title: pageTitle,
  });
}
