import React from "react";
import { View, Text, StyleSheet } from "react-native";
import { Book } from "../../types/types";
import { useTheme } from "../../context/ThemeContext";
import { lightColours } from "../../styles/colours";
import BookInfoRow from "./BookInfoRow";

interface Props {
  item: Book;
}

const formatDate = (value?: string) => {
  if (!value) return undefined;
  const date = new Date(value);
  return isNaN(date.getTime()) ? value : date.toLocaleDateString();
};

const LibraryDataSection: React.FC<Props> = ({ item }) => {
  const { colours } = useTheme();
  const themedStyles = styles(colours);

  const hume = item.humeLibraryData || {};
  const categories = [
    hume.item_category1,
    hume.item_category2,
    hume.item_category3,
    hume.item_category4,
    hume.item_category5,
  ];
  const rawPrice = hume.item_price ?? hume.price;
  const price =
    rawPrice === undefined || rawPrice === null || String(rawPrice) === ""
      ? undefined
      : isNaN(Number(rawPrice))
        ? String(rawPrice)
        : `$${Number(rawPrice).toFixed(2)}`;

  return (
    <View style={themedStyles.container}>
      <Text style={themedStyles.groupTitle}>Item</Text>
      <BookInfoRow label="Barcode" value={hume.item_barcode} monospace />
      <BookInfoRow label="Call Number" value={hume.item_call_number} />
      <BookInfoRow label="Library" value={hume.item_library_code} />
      <BookInfoRow label="Collection" value={hume.item_collection} />
      <BookInfoRow label="Item Type" value={hume.item_type} />
      <BookInfoRow label="Status" value={hume.item_status} />

      <Text style={themedStyles.groupTitle}>Catalogue</Text>
      <BookInfoRow label="Title" value={hume.catalog_title} />
      <BookInfoRow label="Author" value={hume.catalog_author} />
      {categories.map((category, i) => (
        <BookInfoRow key={i} label={`Category ${i + 1}`} value={category} />
      ))}

      <Text style={themedStyles.groupTitle}>Usage</Text>
      <BookInfoRow label="Created" value={formatDate(hume.item_created_date)} />
      <BookInfoRow
        label="Last Activity"
        value={formatDate(hume.item_last_activity_date)}
      />
      <BookInfoRow label="Price" value={price} />
      <BookInfoRow
        label="Total Checkouts"
        value={hume.item_legacy_total_charges}
      />
    </View>
  );
};

const styles = (colours: typeof lightColours) =>
  StyleSheet.create({
    container: {
      paddingHorizontal: 12,
      paddingBottom: 8,
      marginBottom: 10,
    },
    groupTitle: {
      fontSize: 11,
      fontWeight: "700",
      textTransform: "uppercase",
      letterSpacing: 0.6,
      color: colours.idleText,
      marginTop: 10,
      marginBottom: 2,
    },
  });

export default LibraryDataSection;
