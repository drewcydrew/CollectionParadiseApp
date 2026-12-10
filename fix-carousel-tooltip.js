const fs = require('fs');
const p = 'C:\\library-lookup\\src\\ExportScreen.tsx\\CarouselPreview.tsx';
let c = fs.readFileSync(p, 'utf8');

// 1. Add Only Copy badge before the tooltip comment in both paths
const oldComment = '                                  {/* Carousel tooltip */}';
const newComment = [
  '                                  {includeLibraryFields && book.isOnlyCopy === true && (',
  '                                    <View style={themedStyles.onlyCopyBadge}>',
  '                                      <Text style={themedStyles.onlyCopyBadgeText}>Only Copy</Text>',
  '                                    </View>',
  '                                  )}',
  '',
  '                                  {/* Carousel tooltip */}',
].join('\r\n');

const commentCount = c.split(oldComment).length - 1;
c = c.split(oldComment).join(newComment);

// 2. Extend tooltip text to include Only Copy in both paths
// The old text ends with the author ternary and closing </Text>
const oldTooltipEnd = [
  '                                        {author && author !== "Unknown"',
  '                                          ? ` by ${author}`',
  '                                          : ""}',
  '                                      </Text>',
].join('\r\n');

const newTooltipEnd = [
  '                                        {author && author !== "Unknown"',
  '                                          ? ` by ${author}`',
  '                                          : ""}',
  '                                        {includeLibraryFields',
  '                                          ? `\\nOnly Copy: ${book.isOnlyCopy !== undefined ? (book.isOnlyCopy ? "Yes" : "No") : "Unknown"}`',
  '                                          : ""}',
  '                                      </Text>',
].join('\r\n');

const tooltipCount = c.split(oldTooltipEnd).length - 1;
c = c.split(oldTooltipEnd).join(newTooltipEnd);

fs.writeFileSync(p, c, 'utf8');
console.log(`Done. Badge comments replaced: ${commentCount}, tooltip texts replaced: ${tooltipCount}`);
