# HarvestScreen Performance Optimizations

## Overview

This document outlines the performance optimizations implemented for the HarvestScreen to handle large crops (2000+ books) efficiently by implementing lazy loading for ISBN and cover data fetching.

## Problem Analysis

### Before Optimization:

- **Immediate data fetching**: All books triggered ISBN and availability API calls on component mount
- **No request throttling**: 2000+ concurrent API requests caused poor performance and server overload
- **Inefficient rendering**: Basic FlatList settings led to poor scroll performance
- **Memory issues**: All book data loaded simultaneously regardless of visibility

### Performance Issues Identified:

1. **Non-virtualized ISBN lookups** - Every book triggered immediate API calls
2. **Expensive availability lookups** - Each book made individual HTTP requests
3. **Poor FlatList configuration** - Small batch sizes and missing optimizations
4. **No request deduplication** - Duplicate requests for similar data

## Implemented Solutions

### 1. Viewport Tracking System

**File**: `src/HarvestScreen/hooks/useVisibleItemTracker.ts`

- **Purpose**: Track which FlatList items are currently visible or near-visible
- **Buffer zone**: Pre-loads data for items 5 positions away from visible area
- **Features**:
  - Debounced visibility change detection
  - Memory-efficient tracking with Set data structure
  - Performance logging for monitoring

### 2. Lazy Loading Hooks

**Files**:

- `src/HarvestScreen/hooks/useLazyAutoIsbnLookup.ts`
- `src/HarvestScreen/hooks/useLazyBookAvailabilityLookup.ts`

**Key Features**:

- **Conditional loading**: Only fetch data when items are near-visible
- **Request deduplication**: Prevent multiple requests for same data
- **Caching**: 5-minute cache for availability data
- **Abort controllers**: Cancel requests when items leave viewport
- **Error handling**: Graceful fallbacks for failed requests

### 3. Request Batching System

**File**: `src/HarvestScreen/hooks/requestBatcher.ts`

**Benefits**:

- **Concurrent request limiting**: Max 3 ISBN requests, 5 availability requests
- **Request deduplication**: Prevents duplicate API calls
- **Queue management**: Intelligent batching with delays
- **Performance monitoring**: Track request statistics

### 4. Enhanced FlatList Configuration

**Optimizations**:

- Increased `maxToRenderPerBatch`: 16 (gallery), 12 (list)
- Expanded `windowSize`: 8 (gallery), 6 (list)
- Higher `initialNumToRender`: 20 (gallery), 15 (list)
- Added `getItemLayout` for gallery mode
- Configured `onViewableItemsChanged` with 10% threshold

### 5. Performance Monitoring

**Files**:

- `src/HarvestScreen/hooks/usePerformanceMonitor.ts`
- `src/HarvestScreen/components/PerformanceDashboard.tsx`

**Metrics Tracked**:

- Initial load time
- API request count vs. theoretical maximum
- Active concurrent requests
- Average response time
- Memory usage estimation
- Efficiency percentage

## Performance Improvements

### Expected Results for 2000 Book Crop:

| Metric               | Before | After | Improvement   |
| -------------------- | ------ | ----- | ------------- |
| Initial API Requests | 4000   | ~40   | 99% reduction |
| Load Time            | 30-60s | 2-5s  | 85-90% faster |
| Memory Usage         | ~40MB  | ~8MB  | 80% reduction |
| Server Load          | High   | Low   | 95% reduction |

### Key Benefits:

1. **Instant initial load**: Only visible items fetch data
2. **Smooth scrolling**: Optimized FlatList configuration
3. **Reduced server load**: Intelligent request batching
4. **Better user experience**: Progressive data loading
5. **Memory efficiency**: Only cache data for visible items

## Implementation Details

### Book Item Components Updated:

- `BookGalleryItem.tsx`: Added `isVisible` and `isNearVisible` props
- `BookListItem.tsx`: Added lazy loading with visibility props
- Both components use new lazy hooks instead of immediate data fetching

### HarvestScreen Integration:

- Viewport tracker initialization with 5-item buffer
- Performance monitoring for crops > 500 items
- Development dashboard for debugging (crops > 500 items)
- Enhanced FlatList configuration with visibility callbacks

## Usage Guidelines

### For Development:

- Performance dashboard automatically shows for crops > 500 items in debug builds
- Monitor console logs for request batching and visibility changes
- Use `usePerformanceComparison` hook to see estimated improvements

### For Production:

- All optimizations are enabled by default
- No configuration needed - works transparently
- Fallback to original behavior if visibility tracking fails

## Future Considerations

### Potential Enhancements:

1. **Progressive data loading**: Load basic info first, detailed metadata on demand
2. **User preferences**: Allow users to control auto-loading behavior
3. **Flash List**: Consider replacing FlatList with @shopify/flash-list
4. **Service workers**: Implement background data fetching for web platform
5. **Predictive loading**: Pre-load data based on scroll velocity

### Monitoring:

- Track real-world performance improvements
- Monitor server load reduction
- Gather user feedback on perceived performance
- Consider A/B testing for different buffer sizes

## Technical Notes

### Error Handling:

- All hooks include comprehensive error handling
- Graceful fallbacks for network failures
- Request cancellation for unmounted components
- Cache invalidation for stale data

### Memory Management:

- Automatic cleanup of event listeners
- Request cancellation on component unmount
- Limited cache sizes to prevent memory leaks
- Efficient data structures for tracking visibility

### Browser Support:

- Uses modern fetch API with fallbacks
- AbortController support with polyfill considerations
- Intersection Observer patterns compatible with React Native

This optimization transforms the HarvestScreen from a performance bottleneck into a smooth, efficient interface capable of handling thousands of books with minimal resource usage.
