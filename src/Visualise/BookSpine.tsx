import React from "react";
import { G, Rect, Text as SvgText } from "react-native-svg";
import { Book } from "../types/types";
import { lightColours } from "../styles/colours";

interface BookSpineProps {
  book: Book | null;
  x: number;
  y: number;
  width: number;
  height: number;
  color: string;
  colours: typeof lightColours;
  index: number;
  isBlank?: boolean;
}

const BookSpine: React.FC<BookSpineProps> = ({
  book,
  x,
  y,
  width,
  height,
  color,
  colours,
  index,
  isBlank = false,
}) => {
  // If this is a blank book, render it as a grey spine with no text
  if (isBlank || !book) {
    return (
      <G>
        <Rect
          x={x}
          y={y}
          width={width}
          height={height}
          fill={colours.idleText}
          stroke={colours.border}
          strokeWidth={1}
          opacity={0.3}
        />
      </G>
    );
  }

  // Constants
  const TITLE_FONT_SIZE = 13;
  const AUTHOR_FONT_SIZE = 10;
  const PADDING = 30; // Padding from edges

  // Calculate available space for text
  // Text will be rotated -90deg, so it reads bottom-to-top when spine is vertical
  const availableSpace = 10 * (height - 2 * PADDING);

  // Estimate character width (conservative to avoid overflow)
  // At these font sizes, chars are roughly: 13px font = ~8px wide, 10px font = ~6px wide
  const titleCharWidth = 8;
  const authorCharWidth = 6;

  // Calculate how many characters fit
  const maxTitleChars = Math.floor(availableSpace / titleCharWidth);
  const maxAuthorChars = Math.floor(availableSpace / authorCharWidth);

  // Truncate text to fit
  let displayTitle = book.Title || "Untitled";
  if (displayTitle.length > maxTitleChars) {
    displayTitle =
      displayTitle.substring(0, Math.max(0, maxTitleChars - 3)) + "...";
  }

  let displayAuthor = book.Author || "";
  const showAuthor = width > 32 && displayAuthor.length > 0; // Only show if spine wide enough
  if (showAuthor && displayAuthor.length > maxAuthorChars) {
    displayAuthor =
      displayAuthor.substring(0, Math.max(0, maxAuthorChars - 3)) + "...";
  }

  // Position text
  // When rotated -90deg with textAnchor="start", text flows from top to bottom
  // x coordinate controls horizontal position on spine (left-right)
  // y coordinate is the starting point, text extends downward before rotation
  const titleCenterX = x + width / 2; // Center of spine
  const titleStartY = y + PADDING; // Start from top of spine

  return (
    <G>
      {/* Spine background */}
      <Rect
        x={x}
        y={y}
        width={width}
        height={height}
        fill={color}
        stroke={colours.border}
        strokeWidth={1}
      />

      {/* Book title - rotated to read vertically */}
      <SvgText
        x={titleCenterX}
        y={titleStartY}
        fill="#FFFFFF"
        fontSize={TITLE_FONT_SIZE}
        fontWeight="700"
        textAnchor="end"
        transform={`rotate(-90, ${titleCenterX}, ${titleStartY})`}
      >
        {displayTitle}
      </SvgText>

      {/* Spine highlights for depth effect */}
      <Rect
        x={x}
        y={y}
        width={3}
        height={height}
        fill={colours.background}
        opacity={0.15}
      />
    </G>
  );
};

export default BookSpine;
