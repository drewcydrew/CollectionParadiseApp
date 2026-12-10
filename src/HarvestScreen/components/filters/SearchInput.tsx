import React from "react";
import { StyleSheet, Text, View, TextInput } from "react-native";
import { useTheme } from "../../../context/ThemeContext";
import { lightColours } from "../../../styles/colours";

interface SearchInputProps {
  filterText: string;
  onFilterTextChange: (text: string) => void;
}

const SearchInput: React.FC<SearchInputProps> = ({
  filterText,
  onFilterTextChange,
}) => {
  const { colours } = useTheme();
  const themedStyles = styles(colours);

  return (
    <>
      <View style={themedStyles.filterSection}>
        <Text style={themedStyles.filterLabel}>Search Books:</Text>
        <Text style={themedStyles.helpText}>(title, author, ISBN, etc.)</Text>
      </View>
      <TextInput
        style={themedStyles.filterInput}
        placeholder="Search books..."
        placeholderTextColor={colours.text + "60"}
        value={filterText}
        onChangeText={onFilterTextChange}
        autoCorrect={false}
        autoCapitalize="none"
      />
    </>
  );
};

const styles = (colours: typeof lightColours) =>
  StyleSheet.create({
    filterSection: {
      flexDirection: "row",
      alignItems: "center",
      marginBottom: 8,
      marginTop: 8,
    },
    filterLabel: {
      fontSize: 15,
      fontWeight: "600",
      color: colours.text,
    },
    helpText: {
      fontSize: 12,
      color: colours.text,
      fontStyle: "italic",
      marginLeft: 6,
      opacity: 0.7,
    },
    filterInput: {
      backgroundColor: colours.background,
      padding: 12,
      borderRadius: 8,
      borderWidth: 1,
      borderColor: colours.border,
      fontSize: 15,
      color: colours.text,
      marginBottom: 10,
    },
  });

export default SearchInput;
