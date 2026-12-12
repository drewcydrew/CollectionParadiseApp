import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useNavigation } from "@react-navigation/native";
import type { BottomTabNavigationProp } from "@react-navigation/bottom-tabs";
import { useTheme } from "../context/ThemeContext";
import { useSettings } from "../context/EndpointSettings";
import { buildBarcodeCoverUrl } from "../api/coverImageUrl";
import { fetchResultsByBarcodes } from "../api/results";
import { prepareBooksForCropSave } from "../api/cropSavePreprocessing";
import { useCropActions } from "../context/crop/CropContext";
import { useGarden } from "../context/garden/GardenContext";
import type {
  BookClubAssignment,
  BookClubPlan,
} from "../api/bookClubPlans";
import {
  fetchBookClubPlan,
  fetchBookClubPlans,
} from "../api/bookClubPlans";
import type { TabParamList } from "../types/types";

interface AssignmentSection {
  clubName: string;
  assignments: BookClubAssignment[];
}

const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

interface AssignmentYear {
  year: number;
  months: BookClubAssignment[][];
}

interface AssignmentCalendar {
  years: AssignmentYear[];
  undated: BookClubAssignment[];
}

interface AssignmentMonthYear {
  year: number;
  monthIndex: number;
}

function getAssignmentStartDate(
  assignment: BookClubAssignment,
): string | undefined {
  return [
    assignment.assigned_date,
    assignment.assignedDate,
    assignment.dateStart,
  ].find((value): value is string => Boolean(value?.trim()))?.trim();
}

function getAssignmentBarcode(
  assignment: BookClubAssignment,
): string | undefined {
  return (
    assignment.reference_barcode?.trim() ||
    assignment.referenceBarcode?.trim() ||
    undefined
  );
}

function normalizeBarcode(barcode: string): string {
  return barcode.trim().toLowerCase();
}

function parseAssignmentMonthYear(
  startDate: string | undefined,
): AssignmentMonthYear | null {
  if (!startDate) return null;

  const isoMatch = /^(\d{4})-(\d{2})(?:-(\d{2}))?(?:$|T|Z|\s)/i.exec(
    startDate,
  );
  if (isoMatch) {
    const year = Number(isoMatch[1]);
    const month = Number(isoMatch[2]);
    const day = isoMatch[3] ? Number(isoMatch[3]) : 1;
    const lastDayOfMonth =
      month >= 1 && month <= 12
        ? new Date(Date.UTC(year, month, 0)).getUTCDate()
        : 0;

    if (day < 1 || day > lastDayOfMonth) return null;
    return { year, monthIndex: month - 1 };
  }

  const parsedDate = new Date(startDate);
  if (Number.isNaN(parsedDate.getTime())) return null;
  return {
    year: parsedDate.getFullYear(),
    monthIndex: parsedDate.getMonth(),
  };
}

function getAssignmentCalendar(
  assignments: BookClubAssignment[],
): AssignmentCalendar {
  const assignmentsByYear = new Map<number, BookClubAssignment[][]>();
  const undated: BookClubAssignment[] = [];

  assignments.forEach((assignment) => {
    const date = parseAssignmentMonthYear(getAssignmentStartDate(assignment));
    if (!date) {
      undated.push(assignment);
      return;
    }

    let months = assignmentsByYear.get(date.year);
    if (!months) {
      months = Array.from(
        { length: MONTH_NAMES.length },
        (): BookClubAssignment[] => [],
      );
      assignmentsByYear.set(date.year, months);
    }
    months[date.monthIndex].push(assignment);
  });

  const years = Array.from(assignmentsByYear, ([year, months]) => ({
    year,
    months,
  })).sort((left, right) => left.year - right.year);

  return { years, undated };
}

function getAssignmentSections(plan: BookClubPlan): AssignmentSection[] {
  const assignments = plan.last_assignment?.assignments;
  if (!assignments) return [];

  if (Array.isArray(assignments)) {
    const clubs = new Map<string, BookClubAssignment[]>();
    assignments.forEach((assignment) => {
      const clubName =
        assignment.club_name?.trim() || assignment.clubName?.trim() || "Book Club";
      const clubAssignments = clubs.get(clubName) ?? [];
      clubAssignments.push(assignment);
      clubs.set(clubName, clubAssignments);
    });
    return Array.from(clubs, ([clubName, clubAssignments]) => ({
      clubName,
      assignments: clubAssignments,
    }));
  }

  return Object.entries(assignments)
    .map(([clubName, clubAssignments]) => ({
      clubName,
      assignments: Array.isArray(clubAssignments) ? clubAssignments : [],
    }))
    .filter((section) => section.assignments.length > 0);
}

interface AssignmentCoverProps {
  barcode: string | undefined;
  title: string;
  notes?: string;
  serverlessUrl: string;
  backgroundColor: string;
  borderColor: string;
  iconColor: string;
  monthName?: string;
}

const AssignmentCover: React.FC<AssignmentCoverProps> = ({
  barcode,
  title,
  notes,
  serverlessUrl,
  backgroundColor,
  borderColor,
  iconColor,
  monthName,
}) => {
  const [imageLoaded, setImageLoaded] = useState(false);
  const [imageError, setImageError] = useState(false);
  const imageUrl = buildBarcodeCoverUrl(barcode, serverlessUrl);
  const isPoster = monthName !== undefined;
  const coverContainerStyle = isPoster
    ? styles.monthCoverCard
    : styles.assignmentCoverContainer;
  const coverImageStyle = isPoster
    ? styles.monthCoverImage
    : styles.assignmentCoverImage;

  return (
    <View
      style={[
        coverContainerStyle,
        { backgroundColor, borderColor },
      ]}
    >
      {imageUrl && !imageError ? (
        <>
          <Image
            accessibilityLabel={`Cover for ${title}`}
            source={{ uri: imageUrl }}
            style={[
              coverImageStyle,
              { opacity: imageLoaded ? 1 : 0 },
            ]}
            resizeMode="cover"
            onLoad={() => setImageLoaded(true)}
            onError={() => setImageError(true)}
          />
          {!imageLoaded ? (
            <ActivityIndicator size="small" color={iconColor} />
          ) : null}
        </>
      ) : (
        <Ionicons name="book-outline" size={22} color={iconColor} />
      )}
      {monthName ? (
        <>
          <View style={styles.monthBadge}>
            <Text style={styles.monthBadgeText}>{monthName}</Text>
          </View>
          <View style={styles.monthTitleScrim}>
            <Text
              accessibilityLabel={title}
              numberOfLines={3}
              style={styles.monthCoverTitle}
            >
              {title}
            </Text>
            {notes ? (
              <Text numberOfLines={2} style={styles.monthCoverNotes}>
                {notes}
              </Text>
            ) : null}
          </View>
        </>
      ) : null}
    </View>
  );
};

const BookClubsScreen: React.FC = () => {
  const { colours } = useTheme();
  const { serverlessUrl } = useSettings();
  const { createAndLoadCrop } = useCropActions();
  const { activeGardenId } = useGarden();
  const navigation =
    useNavigation<BottomTabNavigationProp<TabParamList, "BookClubs">>();
  const { width } = useWindowDimensions();
  const [plans, setPlans] = useState<BookClubPlan[]>([]);
  const [selectedPlanId, setSelectedPlanId] = useState<number | null>(null);
  const [selectedPlan, setSelectedPlan] = useState<BookClubPlan | null>(null);
  const [loadingPlans, setLoadingPlans] = useState(true);
  const [loadingSelectedPlan, setLoadingSelectedPlan] = useState(false);
  const [plansError, setPlansError] = useState<string | null>(null);
  const [selectedPlanError, setSelectedPlanError] = useState<string | null>(
    null,
  );
  const [creatingCropKey, setCreatingCropKey] = useState<string | null>(null);
  const [cropCreationError, setCropCreationError] = useState<{
    key: string;
    message: string;
  } | null>(null);
  const cropCreationInProgressRef = useRef(false);
  const selectedPlanRequestRef = useRef(0);

  const loadPlans = useCallback(async () => {
    selectedPlanRequestRef.current += 1;
    setLoadingSelectedPlan(false);
    setLoadingPlans(true);
    setPlansError(null);
    try {
      const result = await fetchBookClubPlans(serverlessUrl);
      setPlans(result);
      setSelectedPlanId(null);
      setSelectedPlan(null);
    } catch (error) {
      console.error("[BookClubsScreen] Failed to load plans:", error);
      setPlansError(error instanceof Error ? error.message : String(error));
    } finally {
      setLoadingPlans(false);
    }
  }, [serverlessUrl]);

  useEffect(() => {
    void loadPlans();
  }, [loadPlans]);

  useEffect(
    () => () => {
      selectedPlanRequestRef.current += 1;
    },
    [],
  );

  const handleSelectPlan = async (plan: BookClubPlan) => {
    if (cropCreationInProgressRef.current) return;
    const requestId = selectedPlanRequestRef.current + 1;
    selectedPlanRequestRef.current = requestId;
    setSelectedPlanId(plan.id);
    setSelectedPlan(plan);
    setSelectedPlanError(null);
    setLoadingSelectedPlan(true);

    try {
      const result = await fetchBookClubPlan(serverlessUrl, plan.id);
      if (selectedPlanRequestRef.current === requestId) {
        setSelectedPlan(result);
      }
    } catch (error) {
      console.error("[BookClubsScreen] Failed to load selected plan:", error);
      if (selectedPlanRequestRef.current === requestId) {
        setSelectedPlanError(
          error instanceof Error ? error.message : String(error),
        );
      }
    } finally {
      if (selectedPlanRequestRef.current === requestId) {
        setLoadingSelectedPlan(false);
      }
    }
  };

  const handleCreateClubCrop = async (
    plan: BookClubPlan,
    section: AssignmentSection,
    barcodes: string[],
    key: string,
  ) => {
    if (barcodes.length === 0 || cropCreationInProgressRef.current) return;

    cropCreationInProgressRef.current = true;
    setCreatingCropKey(key);
    setCropCreationError(null);

    try {
      const hydratedBooks = await fetchResultsByBarcodes(
        serverlessUrl,
        barcodes,
      );
      const booksByBarcode = new Map(
        hydratedBooks.flatMap((book) => {
          const barcode = book.humeLibraryData?.item_barcode?.trim();
          return barcode ? [[normalizeBarcode(barcode), book] as const] : [];
        }),
      );
      const missingBarcodes = barcodes.filter(
        (barcode) => !booksByBarcode.has(normalizeBarcode(barcode)),
      );

      if (missingBarcodes.length > 0) {
        throw new Error(
          `Full book details could not be loaded for ${missingBarcodes.length} barcode(s). No crop was created.`,
        );
      }

      const orderedBooks = barcodes.map((barcode) => {
        const book = booksByBarcode.get(normalizeBarcode(barcode));
        if (!book) {
          throw new Error(
            "A barcode could not be matched to its loaded book record.",
          );
        }
        return book;
      });
      const booksForCrop = await prepareBooksForCropSave(
        serverlessUrl,
        orderedBooks,
        { barcodes },
      );
      const crop = await createAndLoadCrop(
        activeGardenId ?? "Demo",
        `Book Club - ${plan.name} - ${section.clubName}`,
        undefined,
        undefined,
        booksForCrop,
      );

      navigation.navigate("Harvest", {
        cropId: crop.id,
        clearFilters: true,
      });
    } catch (error) {
      console.error("[BookClubsScreen] Failed to create club crop:", error);
      setCropCreationError({
        key,
        message:
          error instanceof Error
            ? error.message
            : "An unexpected error occurred while creating the crop.",
      });
    } finally {
      cropCreationInProgressRef.current = false;
      setCreatingCropKey(null);
    }
  };

  const schedule = selectedPlan ? getAssignmentSections(selectedPlan) : [];
  const monthTileBasis =
    width >= 900 ? "15.5%" : width >= 700 ? "31%" : "48%";

  const renderAssignment = (
    assignment: BookClubAssignment,
    keyPrefix: string,
  ) => {
    const title = assignment.title?.trim() || "Untitled assignment";
    const referenceBarcode = getAssignmentBarcode(assignment);
    const notes = assignment.notes?.trim() || undefined;
    const cover = (
      <AssignmentCover
        barcode={referenceBarcode}
        title={title}
        notes={notes}
        serverlessUrl={serverlessUrl}
        backgroundColor={colours.background}
        borderColor={colours.border}
        iconColor={colours.idleText}
      />
    );

    return (
      <View
        key={`${keyPrefix}-${referenceBarcode || "no-barcode"}`}
        style={[styles.assignment, { borderTopColor: colours.border }]}
      >
        <View style={styles.assignmentRow}>
          {cover}
          <View style={styles.assignmentDetails}>
            <Text style={[styles.assignmentTitle, { color: colours.text }]}>
              {title}
            </Text>
            {notes ? (
              <Text
                style={[styles.assignmentMeta, { color: colours.textSecondary }]}
              >
                {notes}
              </Text>
            ) : null}
          </View>
        </View>
      </View>
    );
  };

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colours.background }]}
      contentContainerStyle={styles.content}
    >
      <Text style={[styles.heading, { color: colours.text }]}>
        Book club plans
      </Text>
      <Text style={[styles.description, { color: colours.textSecondary }]}>
        Select a plan to view its latest assignment schedule.
      </Text>

      {loadingPlans && plans.length === 0 ? (
        <View style={styles.centeredState}>
          <ActivityIndicator color={colours.primary} />
          <Text style={[styles.stateText, { color: colours.textSecondary }]}>
            Loading book club plans...
          </Text>
        </View>
      ) : plansError ? (
        <View style={styles.stateCard}>
          <Text style={[styles.stateText, { color: colours.text }]}>
            Could not load book club plans: {plansError}
          </Text>
          <Pressable
            accessibilityRole="button"
            onPress={() => void loadPlans()}
            style={[styles.actionButton, { backgroundColor: colours.primary }]}
          >
            <Text style={styles.actionButtonText}>Try again</Text>
          </Pressable>
        </View>
      ) : plans.length === 0 ? (
        <View style={styles.stateCard}>
          <Text style={[styles.stateText, { color: colours.textSecondary }]}>
            No book club plans are available.
          </Text>
        </View>
      ) : (
        <View style={styles.planList}>
          {plans.map((plan) => {
            const isSelected = selectedPlanId === plan.id;
            return (
              <Pressable
                key={plan.id}
                accessibilityRole="button"
                accessibilityState={{
                  selected: isSelected,
                  disabled: creatingCropKey !== null,
                }}
                disabled={creatingCropKey !== null}
                onPress={() => void handleSelectPlan(plan)}
                style={[
                  styles.planCard,
                  {
                    backgroundColor: colours.panelBackground,
                    borderColor: isSelected ? colours.primary : colours.border,
                  },
                ]}
              >
                <View style={styles.planHeadingRow}>
                  <Text style={[styles.planName, { color: colours.text }]}>
                    {plan.name}
                  </Text>
                  {plan.status ? (
                    <Text
                      style={[
                        styles.status,
                        { color: colours.textSecondary },
                      ]}
                    >
                      {plan.status}
                    </Text>
                  ) : null}
                </View>
                {plan.description ? (
                  <Text
                    style={[
                      styles.planDescription,
                      { color: colours.textSecondary },
                    ]}
                  >
                    {plan.description}
                  </Text>
                ) : null}
              </Pressable>
            );
          })}
        </View>
      )}

      {selectedPlan ? (
        <View style={styles.schedule}>
          <View style={styles.scheduleHeadingRow}>
            <Text style={[styles.heading, { color: colours.text }]}>
              {selectedPlan.name}
            </Text>
            {loadingSelectedPlan ? (
              <ActivityIndicator color={colours.primary} />
            ) : null}
          </View>
          {selectedPlanError ? (
            <Text style={[styles.errorText, { color: colours.warning }]}>
              Could not refresh this plan: {selectedPlanError}
            </Text>
          ) : null}
          {schedule.length === 0 ? (
            <View
              style={[
                styles.stateCard,
                { backgroundColor: colours.panelBackground },
              ]}
            >
              <Text style={[styles.stateText, { color: colours.textSecondary }]}>
                No assignment schedule is available for this plan.
              </Text>
            </View>
          ) : (
            schedule.map((section) => {
              const calendar = getAssignmentCalendar(section.assignments);
              const clubKey = `${selectedPlan.id}-${section.clubName}`;
              const clubBarcodes = Array.from(
                new Set(
                  section.assignments
                    .map(getAssignmentBarcode)
                    .filter((barcode): barcode is string => Boolean(barcode)),
                ),
              );
              const missingBarcodeCount = section.assignments.filter(
                (assignment) => !getAssignmentBarcode(assignment),
              ).length;
              const isCreatingCrop = creatingCropKey === clubKey;
              const clubCropError =
                cropCreationError?.key === clubKey
                  ? cropCreationError.message
                  : null;
              return (
                <View
                  key={section.clubName}
                  style={[
                    styles.clubCard,
                    {
                      backgroundColor: colours.panelBackground,
                      borderColor: colours.border,
                    },
                  ]}
                >
                  <View style={styles.clubHeader}>
                    <View style={styles.clubHeading}>
                      <Text style={[styles.clubName, { color: colours.text }]}>
                        {section.clubName}
                      </Text>
                      {missingBarcodeCount > 0 ? (
                        <Text
                          style={[
                            styles.cropHint,
                            { color: colours.textSecondary },
                          ]}
                        >
                          {missingBarcodeCount} assignment
                          {missingBarcodeCount === 1 ? "" : "s"} without a
                          barcode will be skipped.
                        </Text>
                      ) : null}
                    </View>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Create crop for ${section.clubName}`}
                      accessibilityState={{
                        disabled:
                          clubBarcodes.length === 0 ||
                          creatingCropKey !== null,
                        busy: isCreatingCrop,
                      }}
                      disabled={
                        clubBarcodes.length === 0 || creatingCropKey !== null
                      }
                      onPress={() =>
                        void handleCreateClubCrop(
                          selectedPlan,
                          section,
                          clubBarcodes,
                          clubKey,
                        )
                      }
                      style={({ pressed }) => [
                        styles.createCropButton,
                        {
                          backgroundColor: colours.primary,
                          opacity:
                            clubBarcodes.length === 0 ||
                            (creatingCropKey !== null && !isCreatingCrop)
                              ? 0.5
                              : pressed
                                ? 0.8
                                : 1,
                        },
                      ]}
                    >
                      {isCreatingCrop ? (
                        <ActivityIndicator size="small" color="#FFFFFF" />
                      ) : (
                        <Ionicons
                          name="add-circle-outline"
                          size={16}
                          color="#FFFFFF"
                        />
                      )}
                      <Text style={styles.createCropButtonText}>
                        {isCreatingCrop ? "Creating..." : "Create as crop"}
                      </Text>
                    </Pressable>
                  </View>
                  {clubBarcodes.length === 0 ? (
                    <Text
                      style={[
                        styles.cropHint,
                        { color: colours.textSecondary },
                      ]}
                    >
                      No assignment barcodes are available for this club.
                    </Text>
                  ) : null}
                  {clubCropError ? (
                    <Text style={[styles.errorText, { color: colours.warning }]}>
                      Could not create crop: {clubCropError}
                    </Text>
                  ) : null}
                  {calendar.years.map((year) => (
                    <View key={year.year} style={styles.yearSection}>
                      <Text
                        style={[styles.yearHeading, { color: colours.text }]}
                      >
                        {year.year}
                      </Text>
                      <View style={styles.monthGrid}>
                        {MONTH_NAMES.map((monthName, monthIndex) => {
                          const monthAssignments = year.months[monthIndex];
                          return (
                            <View
                              key={monthName}
                              style={[
                                styles.monthTile,
                                { flexBasis: monthTileBasis },
                              ]}
                            >
                              {monthAssignments.length > 0 ? (
                                monthAssignments.map(
                                  (assignment, index) => {
                                    const title =
                                      assignment.title?.trim() ||
                                      "Untitled assignment";
                                    const barcode =
                                      getAssignmentBarcode(assignment);
                                    const notes =
                                      assignment.notes?.trim() || undefined;

                                    return (
                                      <AssignmentCover
                                        key={`${section.clubName}-${year.year}-${monthIndex}-${index}-${barcode || "no-barcode"}`}
                                        barcode={barcode}
                                        title={title}
                                        notes={notes}
                                        serverlessUrl={serverlessUrl}
                                        backgroundColor={colours.background}
                                        borderColor={colours.border}
                                        iconColor={colours.idleText}
                                        monthName={monthName}
                                      />
                                    );
                                  },
                                )
                              ) : (
                                <View
                                  style={[
                                    styles.emptyMonthCard,
                                    {
                                      backgroundColor:
                                        colours.panelBackground,
                                      borderColor: colours.border,
                                    },
                                  ]}
                                >
                                  <View style={styles.monthBadge}>
                                    <Text style={styles.monthBadgeText}>
                                      {monthName}
                                    </Text>
                                  </View>
                                  <Ionicons
                                    name="book-outline"
                                    size={24}
                                    color={colours.idleText}
                                  />
                                  <Text
                                    style={[
                                      styles.emptyMonth,
                                      { color: colours.textSecondary },
                                    ]}
                                  >
                                    No assignment
                                  </Text>
                                </View>
                              )}
                            </View>
                          );
                        })}
                      </View>
                    </View>
                  ))}
                  {calendar.undated.length > 0 ? (
                    <View style={styles.undatedSection}>
                      <Text
                        style={[
                          styles.undatedHeading,
                          { color: colours.text },
                        ]}
                      >
                        Undated
                      </Text>
                      {calendar.undated.map((assignment, index) =>
                        renderAssignment(
                          assignment,
                          `${section.clubName}-undated-${index}`,
                        ),
                      )}
                    </View>
                  ) : null}
                </View>
              );
            })
          )}
        </View>
      ) : null}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    padding: 16,
    paddingBottom: 32,
  },
  heading: {
    fontSize: 20,
    fontWeight: "700",
  },
  description: {
    fontSize: 14,
    marginTop: 6,
    marginBottom: 16,
  },
  centeredState: {
    alignItems: "center",
    padding: 24,
  },
  stateCard: {
    alignItems: "flex-start",
    borderRadius: 8,
    padding: 16,
  },
  stateText: {
    fontSize: 14,
    lineHeight: 20,
  },
  actionButton: {
    borderRadius: 6,
    marginTop: 12,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  actionButtonText: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "600",
  },
  planList: {
    marginBottom: 24,
  },
  planCard: {
    borderRadius: 8,
    borderWidth: 1,
    marginBottom: 10,
    padding: 14,
  },
  planHeadingRow: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
  },
  planName: {
    flex: 1,
    fontSize: 16,
    fontWeight: "600",
  },
  status: {
    fontSize: 12,
    marginLeft: 8,
    textTransform: "capitalize",
  },
  planDescription: {
    fontSize: 14,
    lineHeight: 19,
    marginTop: 6,
  },
  schedule: {
    marginTop: 4,
  },
  scheduleHeadingRow: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 12,
  },
  errorText: {
    fontSize: 13,
    marginBottom: 10,
  },
  clubCard: {
    borderRadius: 8,
    borderWidth: 1,
    marginBottom: 12,
    paddingHorizontal: 14,
    paddingTop: 12,
  },
  clubHeader: {
    alignItems: "flex-start",
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 8,
  },
  clubHeading: {
    flex: 1,
    marginRight: 10,
  },
  clubName: {
    fontSize: 16,
    fontWeight: "600",
  },
  cropHint: {
    fontSize: 12,
    lineHeight: 16,
    marginTop: 4,
  },
  createCropButton: {
    alignItems: "center",
    borderRadius: 6,
    flexDirection: "row",
    justifyContent: "center",
    minHeight: 36,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  createCropButtonText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "600",
    marginLeft: 5,
  },
  yearSection: {
    marginBottom: 12,
    marginTop: 10,
  },
  yearHeading: {
    fontSize: 18,
    fontWeight: "700",
    marginBottom: 8,
  },
  monthGrid: {
    alignItems: "flex-start",
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
  },
  monthTile: {
    flexGrow: 0,
    flexShrink: 0,
    marginBottom: 10,
  },
  monthCoverCard: {
    alignItems: "center",
    aspectRatio: 2 / 3,
    borderRadius: 8,
    borderWidth: 1,
    justifyContent: "center",
    marginBottom: 8,
    overflow: "hidden",
    position: "relative",
    width: "100%",
  },
  monthCoverImage: {
    ...StyleSheet.absoluteFillObject,
  },
  monthBadge: {
    backgroundColor: "rgba(0, 0, 0, 0.68)",
    borderRadius: 14,
    left: 10,
    paddingHorizontal: 10,
    paddingVertical: 5,
    position: "absolute",
    top: 10,
    zIndex: 1,
  },
  monthBadgeText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "700",
  },
  monthTitleScrim: {
    backgroundColor: "rgba(0, 0, 0, 0.72)",
    bottom: 0,
    left: 0,
    paddingHorizontal: 10,
    paddingVertical: 9,
    position: "absolute",
    right: 0,
  },
  monthCoverTitle: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "700",
    lineHeight: 18,
  },
  monthCoverNotes: {
    color: "#E8E8E8",
    fontSize: 11,
    lineHeight: 15,
    marginTop: 4,
  },
  emptyMonthCard: {
    alignItems: "center",
    aspectRatio: 2 / 3,
    borderRadius: 8,
    borderWidth: 1,
    justifyContent: "center",
    marginBottom: 8,
    overflow: "hidden",
    padding: 12,
    position: "relative",
    width: "100%",
  },
  emptyMonth: {
    fontSize: 13,
    marginTop: 8,
    textAlign: "center",
  },
  undatedSection: {
    marginTop: 12,
  },
  undatedHeading: {
    fontSize: 16,
    fontWeight: "700",
    marginBottom: 4,
  },
  assignment: {
    borderTopWidth: StyleSheet.hairlineWidth,
    marginTop: 10,
    paddingBottom: 12,
    paddingTop: 10,
  },
  assignmentRow: {
    alignItems: "flex-start",
    flexDirection: "row",
  },
  assignmentCoverContainer: {
    alignItems: "center",
    borderRadius: 4,
    borderWidth: StyleSheet.hairlineWidth,
    height: 88,
    justifyContent: "center",
    marginRight: 12,
    overflow: "hidden",
    width: 64,
  },
  assignmentCoverImage: {
    borderRadius: 4,
    height: 88,
    left: 0,
    position: "absolute",
    top: 0,
    width: 64,
  },
  assignmentDetails: {
    flex: 1,
  },
  assignmentTitle: {
    fontSize: 14,
    fontWeight: "500",
  },
  assignmentMeta: {
    fontSize: 13,
    lineHeight: 18,
    marginTop: 4,
  },
});

export default BookClubsScreen;
