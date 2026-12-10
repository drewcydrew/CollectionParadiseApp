import React, { useState } from "react";
import {
  Platform,
  Alert,
  View,
  Modal,
  TouchableWithoutFeedback,
  Text,
  StyleSheet,
} from "react-native";
import Button from "../components/Button";
import * as FileSystem from "expo-file-system/legacy";
import * as Sharing from "expo-sharing";
import { Crop, getCropDisplayImage } from "../types/types";
import { resolveCropImageDataUri } from "./resolveCropImageAsset";
import { buildXlsxBase64 } from "./exportXlsx";
import { printPdfViaBrowser, renderPdfBase64 } from "./pdfExport";
import type { CsvTable } from "./exportFormatters";
import { httpsCallable } from "firebase/functions";
import { functions } from "../api/firebase/firebaseConfig";
import {
  //exportChartAsHtml,
  ChartExportData,
} from "../components/Charts/ChartExporter"; // Updated import path
import { lightColours } from "../styles/colours";
import { useTheme } from "../context/ThemeContext";
import DownloadLinkModal from "./DownloadLinkModal";
import FileEmailModal from "./FileEmailModal";
import CodeModal from "./CodeModal";

const XLSX_MIME = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
const PDF_MIME = "application/pdf";

interface ExportControlsProps {
  crop: Crop | null;
  content: string;
  table?: CsvTable | null;
  format: string;
  onComplete: () => void;
  onCancel: () => void;
  chartData?: any;
  galleryConfig?: any;
  carouselConfig?: any;
  htmlConfig?: any;
  cachedCropImage?: string | null;
  generatedCode?: string;
}

const ExportControls: React.FC<ExportControlsProps> = ({
  crop,
  content,
  table,
  format,
  onComplete,
  onCancel,
  chartData,
  galleryConfig,
  carouselConfig,
  htmlConfig,
  cachedCropImage,
  generatedCode,
}) => {
  const { colours } = useTheme();
  const themedStyles = styles(colours);

  const isXlsx = format === "xlsx";
  const isPdf = format === "pdf";
  // Web cannot produce a PDF file (expo-print prints the page), so PDF email is native only.
  const canEmailFile = !(isPdf && Platform.OS === "web");
  const getXlsxBase64 = async (): Promise<string> => {
    if (!table) throw new Error("No table data to export");
    return buildXlsxBase64(table, "Export");
  };

  const [email, setEmail] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [downloadLinkModalVisible, setDownloadLinkModalVisible] =
    useState(false);
  const [fileEmailModalVisible, setFileEmailModalVisible] = useState(false);
  const [isSharing, setIsSharing] = useState(false);
  const [isEmailingDownloadLink, setIsEmailingDownloadLink] = useState(false);
  const [codeModalVisible, setCodeModalVisible] = useState(false);
  const [exportTypeModalVisible, setExportTypeModalVisible] = useState(false);

  const openFileEmailModal = () => {
    setFileEmailModalVisible(true);
  };

  const closeFileEmailModal = () => {
    setFileEmailModalVisible(false);
  };

  const openDownloadLinkModal = () => {
    setDownloadLinkModalVisible(true);
  };

  const closeDownloadLinkModal = () => {
    setDownloadLinkModalVisible(false);
    setIsEmailingDownloadLink(false);
  };

  // Emailed HTML must reference something the recipient can actually load, so a
  // local-only file:// image is dropped rather than emitted as a dead src.
  const resolveEmailImageSrc = (): string | null => {
    if (cachedCropImage) return cachedCropImage;

    const displayUri = crop ? getCropDisplayImage(crop) : null;
    if (!displayUri) return null;
    if (!/^https?:/i.test(displayUri)) return null;

    return displayUri.startsWith("http:")
      ? displayUri.replace("http:", "https:")
      : displayUri;
  };

  const handleExport = async (emailAddress: string) => {
    if (!crop) return;

    if (!emailAddress || !emailAddress.includes("@")) {
      Alert.alert("Invalid Email", "Please enter a valid email address.");
      return;
    }

    // Save the email for future use
    setEmail(emailAddress);

    // Don't close modal until we start processing - this avoids UI confusion
    setIsSending(true);

    try {
      let modifiedContent = content;

      // For HTML exports, use online image references instead of base64 conversion
      if (format === "html" || format === "gallery" || format === "carousel") {
        const imageUrl = resolveEmailImageSrc();
        if (imageUrl) {
          modifiedContent = content.replace(
            /src="[^"]*crop[^"]*"/g,
            `src="${imageUrl}"`,
          );
        }
      }

      // If we're exporting HTML format with chart data, use the ChartExporterDev
      if (format === "html" && chartData) {
        // Format chart data for ChartExporterDev
        const chartExportData: ChartExportData = {
          title: crop.name,
          charts: {}, // Will be populated below
          showOnLoanItems: true,
          activeChartType: Object.keys(chartData.charts)[0] || "",
          crop: crop, // Pass the entire crop to include book data
          includeIsbn: true, // Pass export options
          includeLibraryFields: true,
          includeOpenLibraryData: true,
        };

        // Convert chartData to the format expected by ChartExporterDev
        if (chartData.charts) {
          Object.entries(chartData.charts).forEach(
            ([type, chartSection]: [string, any]) => {
              // Make sure the chart section has all required properties for ChartExporterDev
              const section = {
                includedItems: chartSection.includedItems || 0,
                excludedItems: chartSection.excludedItems || 0,
                onLoanItems: chartSection.onLoanItems || 0,
                availableItems: chartSection.availableItems || 0,
                itemsByCategory: chartSection.itemsByCategory || [],
                title: chartSection.title || getChartTitle(type),
              };

              // Transform the chart data to the format expected by ChartExporterDev
              const pieChartData = section.itemsByCategory.map((item: any) => ({
                name: item.category,
                value: item.count,
                color: item.color,
                originalData: item, // Pass the original data for stacked charts
              }));

              // Add this chart to the export data
              chartExportData.charts[type] = {
                type,
                title: section.title || getChartTitle(type),
                section,
                chartType: "pie", // Default to pie
                pieChartData,
                filteredBaseData: section.itemsByCategory,
                visibleCats: new Set(
                  section.itemsByCategory.map((i: any) => i.category),
                ),
                total: section.itemsByCategory.reduce(
                  (sum: number, i: any) => sum + i.count,
                  0,
                ),
              };
            },
          );
        }

        const timeoutPromise = new Promise((_, reject) =>
          setTimeout(() => reject(new Error("Operation timed out")), 30000),
        );

        try {
          Alert.alert(
            "Export Sent",
            `Your export has been sent to ${emailAddress}.`,
          );
        } catch (error) {
          console.error("Error in chart export:", error);
          throw error; // Re-throw to be caught in outer catch
        }
        return;
      }

      // For non-chart exports
      let fileExtension, mimeType;

      switch (format) {
        case "pdf":
          fileExtension = "pdf";
          mimeType = PDF_MIME;
          break;
        case "xlsx":
          fileExtension = "xlsx";
          mimeType = XLSX_MIME;
          break;
        case "txt":
          fileExtension = "txt";
          mimeType = "text/plain";
          break;
        case "csv":
          fileExtension = "csv";
          mimeType = "text/csv";
          break;
        case "html":
          fileExtension = "html";
          mimeType = "text/html";
          break;
        case "gallery":
          fileExtension = "html";
          mimeType = "text/html";
          break;
        case "carousel":
          fileExtension = "html";
          mimeType = "text/html";
          break;
        default:
          fileExtension = "txt";
          mimeType = "text/plain";
      }

      const fileName = `${crop.name.replace(
        /\s+/g,
        "_",
      )}_export.${fileExtension}`;

      let base64Content;

      console.log(`Platform: ${Platform.OS}, Starting content conversion`);

      if (isXlsx) {
        base64Content = await getXlsxBase64();
      } else if (isPdf) {
        base64Content = await renderPdfBase64(content);
      } else if (Platform.OS === "web") {
        // On web, directly convert content to base64
        console.log(
          "Web: Converting content to base64, content length:",
          modifiedContent.length,
        );
        base64Content = btoa(unescape(encodeURIComponent(modifiedContent)));
        console.log(
          "Web: Content converted to base64, length:",
          base64Content.length,
        );
      } else {
        // On mobile, use FileSystem
        try {
          console.log("Step 1: Writing file to disk");
          const filePath = FileSystem.documentDirectory + fileName;
          await FileSystem.writeAsStringAsync(filePath, modifiedContent);

          console.log("Step 2: Reading file as base64");
          base64Content = await FileSystem.readAsStringAsync(filePath, {
            encoding: FileSystem.EncodingType.Base64,
          });

          console.log("Step 3: Deleting temporary file");
          await FileSystem.deleteAsync(filePath);
          console.log("File operations completed successfully");
        } catch (fileError) {
          console.error("File system error:", fileError);
          throw new Error(
            `File operation failed: ${
              fileError instanceof Error ? fileError.message : "Unknown error"
            }`,
          );
        }
      }

      // Prepare attachments array - only include the main export file
      const attachments = [
        {
          filename: fileName,
          content: base64Content,
          encoding: "base64",
          contentType: mimeType,
        },
      ];

      console.log(
        `Calling Firebase function with ${attachments.length} attachment`,
      );

      // Use the same payload format as ChartExporter's exportChartAsEmailWithAttachments
      const payload = {
        email: emailAddress,
        attachments: attachments,
        cropName: crop.name,
        format: format,
      };

      console.log(
        "Payload to sendExportEmail:",
        JSON.stringify(
          {
            ...payload,
            attachments: payload.attachments.map((a) => ({
              ...a,
              content: `base64(${a.content.length} chars)`,
            })),
          },
          null,
          2,
        ),
      );

      // Call Firebase function
      const sendEmailPromise = httpsCallable(
        functions,
        "sendExportEmail",
      )(payload);

      const timeoutPromise = new Promise((_, reject) =>
        setTimeout(
          () => reject(new Error("Firebase function timed out")),
          60000,
        ),
      );

      await Promise.race([sendEmailPromise, timeoutPromise]);

      Alert.alert(
        "Export Sent",
        `Your ${format.toUpperCase()} export has been sent to ${emailAddress}. The HTML includes your crop image as an online reference.`,
      );
    } catch (error) {
      console.error("Error exporting crop:", error);
      // More detailed error message
      const errorMsg =
        error instanceof Error ? error.message : "Unknown error occurred";

      Alert.alert("Export Failed", `Failed to send export: ${errorMsg}`);
    } finally {
      setIsSending(false);
    }
  };

  const handleEmailDownloadLink = async (emailAddress: string) => {
    if (!crop) return;

    if (!emailAddress || !emailAddress.includes("@")) {
      Alert.alert("Invalid Email", "Please enter a valid email address.");
      return;
    }

    setIsEmailingDownloadLink(true);

    try {
      let modifiedContent = content;

      // For HTML exports, use online image references instead of base64 conversion
      if (format === "html" || format === "gallery" || format === "carousel") {
        const imageUrl = resolveEmailImageSrc();
        if (imageUrl) {
          modifiedContent = content.replace(
            /src="[^"]*crop[^"]*"/g,
            `src="${imageUrl}"`,
          );
        }
      }

      // Prepare file data (same as regular email export)
      let fileExtension, mimeType;
      switch (format) {
        case "pdf":
          fileExtension = "pdf";
          mimeType = PDF_MIME;
          break;
        case "xlsx":
          fileExtension = "xlsx";
          mimeType = XLSX_MIME;
          break;
        case "txt":
          fileExtension = "txt";
          mimeType = "text/plain";
          break;
        case "csv":
          fileExtension = "csv";
          mimeType = "text/csv";
          break;
        case "html":
          fileExtension = "html";
          mimeType = "text/html";
          break;
        case "gallery":
          fileExtension = "html";
          mimeType = "text/html";
          break;
        case "carousel":
          fileExtension = "html";
          mimeType = "text/html";
          break;
        default:
          fileExtension = "txt";
          mimeType = "text/plain";
      }

      const fileName = `${crop.name.replace(
        /\s+/g,
        "_",
      )}_export.${fileExtension}`;
      let base64Content;

      if (isXlsx) {
        base64Content = await getXlsxBase64();
      } else if (isPdf) {
        base64Content = await renderPdfBase64(content);
      } else if (Platform.OS === "web") {
        base64Content = btoa(unescape(encodeURIComponent(modifiedContent)));
      } else {
        try {
          const filePath = FileSystem.documentDirectory + fileName;
          await FileSystem.writeAsStringAsync(filePath, modifiedContent);
          base64Content = await FileSystem.readAsStringAsync(filePath, {
            encoding: FileSystem.EncodingType.Base64,
          });
          await FileSystem.deleteAsync(filePath);
        } catch (fileError) {
          throw new Error(
            `File operation failed: ${
              fileError instanceof Error ? fileError.message : "Unknown error"
            }`,
          );
        }
      }

      // Prepare attachments array - only include the main export file
      const attachments = [
        {
          filename: fileName,
          content: base64Content,
          encoding: "base64",
          contentType: mimeType,
        },
      ];

      // Create payload for download link email - send to support email with user email in body
      const payload = {
        email: "support@collectionparadise.com.au", // Fixed support email
        attachments: attachments,
        cropName: crop.name,
        format: format,
        userEmail: emailAddress, // Include user's email for PowerAutomate processing
        isDownloadLink: true, // Flag to indicate this is a download link request
        subject: "FILE FOR EXPORT", // Specific subject for PowerAutomate
        body: `XXX${emailAddress}XXX`, // Body should only contain the user's email
      };

      console.log(
        "Sending download link request to support email:",
        payload.email,
      );

      // Call Firebase function (same function, but different payload)
      const sendEmailPromise = httpsCallable(
        functions,
        "sendExportEmail",
      )(payload);
      const timeoutPromise = new Promise((_, reject) =>
        setTimeout(
          () => reject(new Error("Firebase function timed out")),
          60000,
        ),
      );

      await Promise.race([sendEmailPromise, timeoutPromise]);

      Alert.alert(
        "Download Link Requested",
        `Your download link request for ${format.toUpperCase()} export has been submitted. You will receive an email at ${emailAddress} with download instructions shortly. The HTML includes your crop image as an online reference.`,
      );
    } catch (error) {
      console.error("Error requesting download link:", error);
      const errorMsg =
        error instanceof Error ? error.message : "Unknown error occurred";
      Alert.alert(
        "Download Link Request Failed",
        `Failed to request download link: ${errorMsg}`,
      );
    } finally {
      setIsEmailingDownloadLink(false);
    }
  };

  const handleDirectShare = async () => {
    if (!crop) return;

    setIsSharing(true);

    try {
      let modifiedContent = content;
      let filesToShare: string[] = [];
      let cropImagePath: string | null = null;

      // For HTML exports, we need to process the crop image
      if (
        (format === "html" || format === "gallery" || format === "carousel") &&
        getCropDisplayImage(crop)
      ) {
        try {
          console.log("Processing crop image for HTML export...");
          const cropImageFileName = `${crop.name.replace(
            /\s+/g,
            "_",
          )}_crop_image.jpg`;

          let cropImageDataUri: string | null = cachedCropImage ?? null;

          if (!cropImageDataUri) {
            console.log("No cached image, fetching...");
            cropImageDataUri = await resolveCropImageDataUri(
              getCropDisplayImage(crop),
            );

            // Attach the image alongside the export so it can be shared separately.
            if (cropImageDataUri && Platform.OS !== "web") {
              cropImagePath = FileSystem.documentDirectory + cropImageFileName;
              await FileSystem.writeAsStringAsync(
                cropImagePath,
                cropImageDataUri.replace(/^data:image\/\w+;base64,/, ""),
                { encoding: FileSystem.EncodingType.Base64 },
              );
              filesToShare.push(cropImagePath);
            }
          }

          if (cropImageDataUri) {
            modifiedContent = content
              .replace(/src="[^"]*crop[^"]*"/g, `src="${cropImageDataUri}"`)
              .replace(getCropDisplayImage(crop)!, cropImageDataUri);
          }
        } catch (imageError) {
          console.warn("Failed to process crop image:", imageError);
        }
      }

      // Determine file extension and MIME type
      let fileExtension, mimeType;
      switch (format) {
        case "pdf":
          fileExtension = "pdf";
          mimeType = PDF_MIME;
          break;
        case "xlsx":
          fileExtension = "xlsx";
          mimeType = XLSX_MIME;
          break;
        case "txt":
          fileExtension = "txt";
          mimeType = "text/plain";
          break;
        case "csv":
          fileExtension = "csv";
          mimeType = "text/csv";
          break;
        case "html":
          fileExtension = "html";
          mimeType = "text/html";
          break;
        case "gallery":
          fileExtension = "html";
          mimeType = "text/html";
          break;
        case "carousel":
          fileExtension = "html";
          mimeType = "text/html";
          break;
        default:
          fileExtension = "txt";
          mimeType = "text/plain";
      }

      const fileName = `${crop.name.replace(
        /\s+/g,
        "_",
      )}_export.${fileExtension}`;

      // PDF on web opens the browser print dialog, where the user saves as PDF.
      if (isPdf && Platform.OS === "web") {
        printPdfViaBrowser(modifiedContent);
        return;
      }

      // Web should download the generated file directly to the device.
      if (Platform.OS === "web") {
        const blob = isXlsx
          ? new Blob([Uint8Array.from(atob(await getXlsxBase64()), (char) => char.charCodeAt(0))], {
              type: mimeType,
            })
          : new Blob([modifiedContent], {
              type: `${mimeType};charset=utf-8`,
            });
        const objectUrl = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.download = fileName;
        link.href = objectUrl;
        link.click();
        URL.revokeObjectURL(objectUrl);
        return;
      }

      // Use documentDirectory for better persistence
      const fileUri = FileSystem.documentDirectory + fileName;

      // Write the main export file
      if (isXlsx) {
        await FileSystem.writeAsStringAsync(fileUri, await getXlsxBase64(), {
          encoding: FileSystem.EncodingType.Base64,
        });
      } else if (isPdf) {
        await FileSystem.writeAsStringAsync(fileUri, await renderPdfBase64(content), {
          encoding: FileSystem.EncodingType.Base64,
        });
      } else {
        await FileSystem.writeAsStringAsync(fileUri, modifiedContent);
      }

      // Verify the main file was created
      const mainFileInfo = await FileSystem.getInfoAsync(fileUri);
      if (!mainFileInfo.exists) {
        throw new Error("Failed to save main export file");
      }

      filesToShare.unshift(fileUri); // Add main file at the beginning

      // Check if sharing is available
      const isAvailable = await Sharing.isAvailableAsync();
      if (!isAvailable) {
        Alert.alert(
          "Sharing Not Available",
          "Sharing is not available on this device.",
        );
        return;
      }

      // Function to clean up files
      const cleanupFiles = async () => {
        for (const fileUri of filesToShare) {
          try {
            await FileSystem.deleteAsync(fileUri, { idempotent: true });
            console.log("Cleaned up file:", fileUri);
          } catch (cleanupError) {
            console.warn("Error cleaning up file:", fileUri, cleanupError);
          }
        }
      };

      // Share the files
      if (filesToShare.length === 1) {
        // Only main export file
        try {
          await Sharing.shareAsync(filesToShare[0], {
            mimeType,
            dialogTitle: `Share ${crop.name} Export`,
          });
          // Clean up after successful sharing
          await cleanupFiles();
        } catch (shareError) {
          console.error("Error sharing main file:", shareError);
          await cleanupFiles();
          throw shareError;
        }
      } else if (filesToShare.length === 2) {
        // Main file + crop image (mobile only)
        // Since Expo Sharing doesn't support multiple files directly,
        // we'll share them sequentially with user choice

        // Helper function to share main file only
        const shareMainFile = async () => {
          try {
            await Sharing.shareAsync(filesToShare[0], {
              mimeType,
              dialogTitle: `Share ${crop.name} Export`,
            });
            console.log("Main file shared successfully");
          } catch (shareError) {
            console.error("Error sharing main file:", shareError);
            throw shareError;
          }
        };

        // Helper function to share image file only
        const shareImageFile = async () => {
          try {
            // Verify file still exists before sharing
            const imageFileInfo = await FileSystem.getInfoAsync(
              filesToShare[1],
            );
            if (!imageFileInfo.exists) {
              throw new Error("Image file no longer exists");
            }

            await Sharing.shareAsync(filesToShare[1], {
              mimeType: "image/jpeg",
              dialogTitle: `Share ${crop.name} Cover Image`,
            });
            console.log("Image file shared successfully");
          } catch (shareError) {
            console.error("Error sharing image file:", shareError);
            throw shareError;
          }
        };

        // Helper function to share both files sequentially
        const shareBothFiles = async () => {
          try {
            // Share main file first
            await shareMainFile();

            // Wait a moment, then share image
            await new Promise((resolve) => setTimeout(resolve, 1000));
            await shareImageFile();
            console.log("Both files shared successfully");
          } catch (shareError) {
            console.error("Error sharing files:", shareError);
            throw shareError;
          }
        };

        Alert.alert(
          "Multiple Files to Share",
          `This export includes 2 files:\n1. ${fileName}\n2. ${crop.name.replace(
            /\s+/g,
            "_",
          )}_crop_image.jpg\n\nWhich would you like to share?`,
          [
            {
              text: "Export File Only",
              onPress: async () => {
                try {
                  await shareMainFile();
                } catch (error) {
                  Alert.alert("Share Failed", "Failed to share export file.");
                } finally {
                  await cleanupFiles();
                }
              },
            },
            {
              text: "Both Files",
              onPress: async () => {
                try {
                  await shareBothFiles();
                } catch (error) {
                  Alert.alert("Share Failed", "Failed to share files.");
                } finally {
                  await cleanupFiles();
                }
              },
            },
            {
              text: "Cover Image Only",
              onPress: async () => {
                try {
                  await shareImageFile();
                } catch (error) {
                  Alert.alert("Share Failed", "Failed to share cover image.");
                } finally {
                  await cleanupFiles();
                }
              },
            },
          ],
          {
            cancelable: true,
            onDismiss: async () => {
              // Clean up if user cancels
              await cleanupFiles();
            },
          },
        );
      } else {
        // Fallback: share main file only
        try {
          await Sharing.shareAsync(filesToShare[0], {
            mimeType,
            dialogTitle: `Share ${crop.name} Export`,
          });
          await cleanupFiles();
        } catch (shareError) {
          console.error("Error sharing file:", shareError);
          await cleanupFiles();
          throw shareError;
        }
      }
    } catch (error) {
      console.error("Error sharing crop:", error);
      const errorMsg =
        error instanceof Error ? error.message : "Unknown error occurred";
      Alert.alert("Share Failed", `Failed to share export: ${errorMsg}`);
    } finally {
      setIsSharing(false);
    }
  };

  // Helper function to get chart titles
  function getChartTitle(type: string): string {
    const titles: { [key: string]: string } = {
      status: "Status Distribution",
      type: "Item Type Distribution",
      library: "Library Distribution",
      collection: "Collection Distribution",
      category: "Category Distribution",
      criteria: "Criteria Distribution",
      age: "Age Distribution",
      inactivity: "Inactivity Distribution",
      charges: "Circulation Distribution",
      category1: "Category 1 Distribution",
      category2: "Category 2 Distribution",
      category3: "Category 3 Distribution",
      category4: "Category 4 Distribution",
      category5: "Category 5 Distribution",
      author: "Author Distribution",
    };

    return (
      titles[type] ||
      `${type.charAt(0).toUpperCase() + type.slice(1)} Distribution`
    );
  }

  return (
    <>
      {/* Download action is displayed in the ExportScreen header. */}
      <Button
        label="Download"
        icon="cloud-download-outline"
        variant="primary"
        size="sm"
        loading={isSending || isSharing || isEmailingDownloadLink}
        style={themedStyles.exportButton}
        onPress={() => setExportTypeModalVisible(true)}
        disabled={!crop || isSending || isSharing || isEmailingDownloadLink}
      />

      {/* Export type picker modal */}
      <Modal
        visible={exportTypeModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setExportTypeModalVisible(false)}
      >
        <TouchableWithoutFeedback
          onPress={() => setExportTypeModalVisible(false)}
        >
          <View style={themedStyles.modalOverlay}>
            <TouchableWithoutFeedback>
              <View style={themedStyles.pickerSheet}>
                <Text style={themedStyles.pickerTitle}>
                  Download options
                </Text>

                {generatedCode && !isPdf && (
                  <Button
                    label="View embed code"
                    icon="code-outline"
                    variant="ghost"
                    fullWidth
                    style={themedStyles.pickerRow}
                    onPress={() => {
                      setExportTypeModalVisible(false);
                      setCodeModalVisible(true);
                    }}
                  />
                )}

                <Button
                  label="Download"
                  icon="cloud-download-outline"
                  variant="ghost"
                  fullWidth
                  style={themedStyles.pickerRow}
                  onPress={() => {
                    setExportTypeModalVisible(false);
                    handleDirectShare();
                  }}
                />

                {canEmailFile && (
                  <>
                    <Button
                      label="Email download link"
                      icon="cloud-download-outline"
                      variant="ghost"
                      fullWidth
                      style={themedStyles.pickerRow}
                      onPress={() => {
                        setExportTypeModalVisible(false);
                        openDownloadLinkModal();
                      }}
                    />

                    <Button
                      label="Email file"
                      icon="mail-outline"
                      variant="ghost"
                      fullWidth
                      style={themedStyles.pickerRow}
                      onPress={() => {
                        setExportTypeModalVisible(false);
                        openFileEmailModal();
                      }}
                    />
                  </>
                )}

                <Button
                  label="Cancel"
                  variant="ghost"
                  fullWidth
                  style={themedStyles.pickerCancelRow}
                  onPress={() => setExportTypeModalVisible(false)}
                />
              </View>
            </TouchableWithoutFeedback>
          </View>
        </TouchableWithoutFeedback>
      </Modal>

      {/* Export modals */}
      <DownloadLinkModal
        visible={downloadLinkModalVisible}
        onClose={closeDownloadLinkModal}
        onSubmit={handleEmailDownloadLink}
        isLoading={isEmailingDownloadLink}
      />

      <FileEmailModal
        visible={fileEmailModalVisible}
        onClose={closeFileEmailModal}
        onSubmit={handleExport}
        isLoading={isSending}
        format={format}
      />

      <CodeModal
        visible={codeModalVisible}
        onClose={() => setCodeModalVisible(false)}
        code={generatedCode || ""}
        title={`${format.toUpperCase()} Code`}
        subtitle="Copy this code to embed in your website"
      />
    </>
  );
};

const styles = (colours: typeof lightColours) =>
  StyleSheet.create({
    exportButton: {
      minWidth: 82,
    },
    // â”€â”€ Export type picker â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
    modalOverlay: {
      flex: 1,
      backgroundColor: "rgba(0,0,0,0.45)",
      justifyContent: "flex-end",
    },
    pickerSheet: {
      backgroundColor: colours.panelBackground,
      borderTopLeftRadius: 16,
      borderTopRightRadius: 16,
      paddingTop: 16,
      paddingBottom: 32,
    },
    pickerTitle: {
      fontSize: 13,
      fontWeight: "600",
      color: colours.idleText,
      textAlign: "center",
      paddingHorizontal: 20,
      paddingBottom: 12,
      borderBottomWidth: 1,
      borderBottomColor: colours.border,
      marginBottom: 4,
    },
    pickerRow: {
      justifyContent: "flex-start",
      paddingHorizontal: 24,
      minHeight: 52,
    },
    pickerCancelRow: {
      minHeight: 52,
      borderTopWidth: 1,
      borderTopColor: colours.border,
      marginTop: 4,
    },
  });

export default ExportControls;
