import { Platform } from "react-native";

import { getAuthHeaders } from "./httpClient";
import { handleApiError } from "./utils";

export interface ShelfOcrBook {
  title: string;
  author: string | null;
  confidence: number;
}

export interface ShelfOcrResponse {
  rawText: string;
  confidence: number;
  /** One entry per detected book, title and author kept separate. */
  books: ShelfOcrBook[];
  /** Legacy "Title - Author" strings. */
  titles: string[];
  moodSummary: string;
  conversationStarters: string[];
}

const cleanText = (value: unknown): string =>
  typeof value === "string" ? value.replace(/\s+/g, " ").trim() : "";

/** Splits a legacy "Title - Author" string on its last " - ". */
const splitLegacyTitle = (value: string): { title: string; author: string | null } => {
  const source = cleanText(value);
  const delimiterIndex = source.lastIndexOf(" - ");
  if (delimiterIndex < 0) {
    return { title: source, author: null };
  }
  return {
    title: source.slice(0, delimiterIndex).trim(),
    author: source.slice(delimiterIndex + 3).trim() || null,
  };
};

/** Reads `books`, or derives them from legacy `titles` when talking to an older server. */
const parseShelfBooks = (
  rawBooks: unknown,
  titles: string[],
  fallbackConfidence: number,
): ShelfOcrBook[] => {
  const source: unknown[] = Array.isArray(rawBooks)
    ? rawBooks
    : titles.map(splitLegacyTitle);

  return source.flatMap((raw) => {
    if (!raw || typeof raw !== "object") return [];
    const record = raw as Record<string, unknown>;
    const title = cleanText(record.title);
    if (!title) return [];
    const author = cleanText(record.author);
    const confidence = Number(record.confidence);
    return [
      {
        title,
        author: author || null,
        confidence: Number.isFinite(confidence) ? confidence : fallbackConfidence,
      },
    ];
  });
};

export async function analyzeShelfImage(
  serverlessUrl: string,
  imageUri: string,
): Promise<ShelfOcrResponse> {
  const url = `${serverlessUrl}/shelf-ocr`;

  try {
    const formData = new FormData();

    if (Platform.OS === "web") {
      const imageResponse = await fetch(imageUri);
      const blob = await imageResponse.blob();
      formData.append("image", blob, "shelf-image.jpg");
    } else {
      formData.append("image", {
        uri: imageUri,
        type: "image/jpeg",
        name: "shelf-image.jpg",
      } as unknown as Blob);
    }

    const response = await fetch(url, {
      method: "POST",
      body: formData,
      headers: {
        ...getAuthHeaders(),
      },
    });

    await handleApiError(response);

    const data = (await response.json()) as Partial<ShelfOcrResponse> & {
      error?: string;
    };

    if (data.error) {
      throw new Error(data.error);
    }

    const confidence =
      typeof data.confidence === "number"
        ? data.confidence
        : Number(data.confidence ?? 0);
    const titles = Array.isArray(data.titles)
      ? data.titles.filter((title): title is string => typeof title === "string")
      : [];

    return {
      rawText: typeof data.rawText === "string" ? data.rawText : "",
      confidence,
      books: parseShelfBooks(data.books, titles, confidence),
      titles,
      moodSummary:
        typeof data.moodSummary === "string" ? data.moodSummary : "",
      conversationStarters: Array.isArray(data.conversationStarters)
        ? data.conversationStarters.filter(
            (starter): starter is string => typeof starter === "string",
          )
        : [],
    };
  } catch (error) {
    console.error("[Shelf OCR API] Error analyzing shelf image:", error);
    throw error;
  }
}
