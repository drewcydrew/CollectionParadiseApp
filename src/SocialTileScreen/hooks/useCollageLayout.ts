import { useMemo } from 'react';
import { Layout, AspectRatio } from '../components/LayoutSelector';
import { LAYOUT } from '../DesignSystem';

interface CollageLayoutConfig {
  collageWidth: number;
  collageHeight: number;
  previewContainerWidth: number;
  previewContainerHeight: number;
  aspectRatio: number;
}

interface UseCollageLayoutParams {
  screenWidth: number;
  screenHeight: number;
  headerHeight: number;
  selectedAspectRatio: AspectRatio;
  selectedLayout: Layout;
  isMobile: boolean;
  isTablet: boolean;
  isLandscape: boolean;
  sidebarVisible: boolean;
  /** When true, subtracts the portrait tab bar + panel height from available height */
  isPortrait?: boolean;
}

/**
 * Hook to calculate collage dimensions and layout
 * Consolidates the complex dimension calculation logic
 */
export const useCollageLayout = ({
  screenWidth,
  screenHeight,
  headerHeight,
  selectedAspectRatio,
  selectedLayout,
  isMobile,
  isTablet,
  isLandscape,
  sidebarVisible,
  isPortrait = false,
}: UseCollageLayoutParams): CollageLayoutConfig => {
  
  // Step 1: Calculate available space for preview
  const previewDimensions = useMemo(() => {
    let availableWidth = screenWidth;
    let availableHeight = screenHeight - headerHeight;

    // In portrait mode, subtract the tab bar and the fixed-height bottom panel
    if (isPortrait) {
      availableHeight -= LAYOUT.portraitTabBarHeight + LAYOUT.portraitPanelHeight;
    }

    // Subtract sidebar width if visible
    if (sidebarVisible && !isMobile) {
      const sidebarWidth = isTablet ? LAYOUT.sidebarWidth.tablet : LAYOUT.sidebarWidth.desktop;
      availableWidth -= sidebarWidth;
    }

    // Apply preview padding
    const padding = LAYOUT.previewPadding * 2;
    availableWidth -= padding;
    availableHeight -= padding;

    return {
      width: Math.max(100, availableWidth),
      height: Math.max(100, availableHeight),
    };
  }, [screenWidth, screenHeight, headerHeight, isMobile, isTablet, sidebarVisible, isPortrait]);

  // Step 2: Calculate aspect ratio
  const aspectRatio = useMemo(() => {
    switch (selectedAspectRatio) {
      case 'portrait':
        return 1.4; // height / width (taller than wide)
      case 'square':
        return 1.0; // perfect square
      case 'landscape':
        return 0.7; // shorter than wide
      default:
        return 1.0;
    }
  }, [selectedAspectRatio]);

  // Step 3: Calculate collage dimensions that fit within preview area
  const collageDimensions = useMemo(() => {
    const { width: maxWidth, height: maxHeight } = previewDimensions;
    
    // Calculate dimensions based on aspect ratio
    // aspectRatio = height / width
    let collageWidth = maxWidth;
    let collageHeight = collageWidth * aspectRatio;

    // If height exceeds maxHeight, recalculate based on height
    if (collageHeight > maxHeight) {
      collageHeight = maxHeight;
      collageWidth = collageHeight / aspectRatio;
    }

    // Ensure minimum dimensions
    collageWidth = Math.max(200, Math.floor(collageWidth));
    collageHeight = Math.max(200, Math.floor(collageHeight));

    return {
      width: collageWidth,
      height: collageHeight,
    };
  }, [previewDimensions, aspectRatio]);

  return {
    collageWidth: collageDimensions.width,
    collageHeight: collageDimensions.height,
    previewContainerWidth: previewDimensions.width,
    previewContainerHeight: previewDimensions.height,
    aspectRatio,
  };
};
