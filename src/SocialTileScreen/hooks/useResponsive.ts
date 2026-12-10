import { useMemo } from 'react';
import { useWindowDimensions } from 'react-native';

interface ResponsiveConfig {
  screenWidth: number;
  screenHeight: number;
  isLandscape: boolean;
  isMobile: boolean;
  isTablet: boolean;
  isDesktop: boolean;
  contentWidth: number;
  contentHeight: number;
}

/**
 * Hook to provide responsive utilities and screen dimensions
 * Consolidates responsive logic from calculateResponsiveDimensions
 */
export const useResponsive = (): ResponsiveConfig => {
  const { width: screenWidth, height: screenHeight } = useWindowDimensions();

  return useMemo(() => {
    const isLandscape = screenWidth > screenHeight;
    
    // Device type detection
    const isMobile = screenWidth < 768;
    const isTablet = screenWidth >= 768 && screenWidth < 1024;
    const isDesktop = screenWidth >= 1024;

    // Content area (accounting for safe areas)
    const contentWidth = screenWidth;
    const contentHeight = screenHeight;

    return {
      screenWidth,
      screenHeight,
      isLandscape,
      isMobile,
      isTablet,
      isDesktop,
      contentWidth,
      contentHeight,
    };
  }, [screenWidth, screenHeight]);
};
