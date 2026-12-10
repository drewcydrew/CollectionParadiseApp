import { useState, useCallback } from "react";
import { Book } from "../../types/types";

export interface BarcodeScannerBooksState {
  scannedBooks: Book[];
  isScanning: boolean;
  hasNewBooks: boolean;
  addScannedBooks: (books: Book | Book[]) => void;
  clearScannedBooks: () => void;
  setIsScanning: (scanning: boolean) => void;
  consumeScannedBooks: () => Book[];
}

export const useBarcodeScannerBooks = (): BarcodeScannerBooksState => {
  const [scannedBooks, setScannedBooks] = useState<Book[]>([]);
  const [isScanning, setIsScanning] = useState(false);
  const [hasNewBooks, setHasNewBooks] = useState(false);

  const addScannedBooks = useCallback((books: Book | Book[]) => {
    const booksArray = Array.isArray(books) ? books : [books];
    
    setScannedBooks(prev => [...prev, ...booksArray]);
    setHasNewBooks(true);
  }, []);

  const clearScannedBooks = useCallback(() => {
    setScannedBooks([]);
    setHasNewBooks(false);
  }, []);

  const consumeScannedBooks = useCallback(() => {
    const books = [...scannedBooks];
    setScannedBooks([]);
    setHasNewBooks(false);
    return books;
  }, [scannedBooks]);

  return {
    scannedBooks,
    isScanning,
    hasNewBooks,
    addScannedBooks,
    clearScannedBooks,
    setIsScanning,
    consumeScannedBooks,
  };
};
