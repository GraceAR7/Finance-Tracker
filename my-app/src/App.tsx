declare global {
  interface Window {
    showSaveFilePicker: (options?: {
      suggestedName?: string;
      types?: Array<{
        description?: string;
        accept: Record<string, string[]>;
      }>;
    }) => Promise<FileSystemFileHandle>;
  }
}

import React, { useState, useEffect, useCallback } from 'react';

interface Expense {
  id: string;
  date: string; // Format: YYYY-MM-DD
  category: string;
  description: string;
  amount: number;
}

export default function App() {
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [fileHandle, setFileHandle] = useState<FileSystemFileHandle | null>(null);
  const [syncStatus, setSyncStatus] = useState<string>('Not connected to a file');

  // Form states
  const [date, setDate] = useState<string>(new Date().toISOString().split('T')[0]);
  const [category, setCategory] = useState<string>('Food');
  const [description, setDescription] = useState<string>('');
  const [amount, setAmount] = useState<string>('');

  // Filter states
  const [selectedYear, setSelectedYear] = useState<string>('All');
  const [selectedMonth, setSelectedMonth] = useState<string>('All');

  // 1. Convert array of expenses to CSV string
  const convertToCSV = (data: Expense[]): string => {
    const headers = ['ID', 'Year', 'Month', 'Day', 'FullDate', 'Category', 'Description', 'Amount'];
    const rows = data.map((item) => {
      const [year, month, day] = item.date.split('-');
      // Escape quotes in description to prevent breaking CSV columns
      const safeDesc = `"${item.description.replace(/"/g, '""')}"`;
      return [item.id, year, month, day, item.date, item.category, safeDesc, item.amount].join(',');
    });
    return [headers.join(','), ...rows].join('\n');
  };

  // 2. Write CSV string directly to the connected local file
  const syncToDisk = useCallback(
    async (currentExpenses: Expense[]) => {
      if (!fileHandle) return;
      try {
        setSyncStatus('Saving...');
        const csvContent = convertToCSV(currentExpenses);
        const writable = await fileHandle.createWritable();
        await writable.write(csvContent);
        await writable.close();
        setSyncStatus(`Synced at ${new Date().toLocaleTimeString()}`);
      } catch (err) {
        console.error('Failed to write file:', err);
        setSyncStatus('Error saving file (permission lost?)');
      }
    },
    [fileHandle]
  );

  // Trigger real-time file write whenever `expenses` state updates
  useEffect(() => {
    if (fileHandle) {
      syncToDisk(expenses);
    }
  }, [expenses, fileHandle, syncToDisk]);

  // 3. Create or select a local CSV file
  const handleConnectFile = async () => {
    try {
      const handle = await window.showSaveFilePicker({
        suggestedName: 'expenses.csv',
        types: [
          {
            description: 'CSV Files',
            accept: { 'text/csv': ['.csv'] },
          },
        ],
      });
      setFileHandle(handle);
      setSyncStatus('Connected! Ready to sync.');
    } catch (err) {
      console.log('File picker cancelled or unsupported browser:', err);
    }
  };

  // 4. Add a new expense
  const handleAddExpense = (e: React.FormEvent) => {
    e.preventDefault();
    if (!description || !amount || !date) return;

    const newExpense: Expense = {
      id: crypto.randomUUID().slice(0, 8),
      date,
      category,
      description,
      amount: parseFloat(amount),
    };

    setExpenses((prev) => [...prev, newExpense]);
    setDescription('');
    setAmount('');
  };

  // 5. Delete an expense
  const handleDelete = (id: string) => {
    setExpenses((prev) => prev.filter((exp) => exp.id !== id));
  };

  // Filter logic by Year and Month
  const filteredExpenses = expenses.filter((exp) => {
    const [year, month] = exp.date.split('-');
    const matchYear = selectedYear === 'All' || year === selectedYear;
    const matchMonth = selectedMonth === 'All' || month === selectedMonth;
    return matchYear && matchMonth;
  });

  const availableYears = Array.from(new Set(expenses.map((e) => e.date.split('-')[0])));

  return (
    <div style={{ maxWidth: '800px', margin: '2rem auto', fontFamily: 'sans-serif' }}>
      <h1>Real-Time CSV Expense Tracker</h1>

      {/* File Connection Banner */}
      <div style={{ padding: '1rem', background: '#f4f4f4', borderRadius: '8px', marginBottom: '1.5rem' }}>
        <button onClick={handleConnectFile} style={{ padding: '0.5rem 1rem', cursor: 'pointer' }}>
          {fileHandle ? 'Change Target CSV File' : 'Select / Create CSV File to Sync'}
        </button>
        <span style={{ marginLeft: '1rem', fontWeight: 'bold' }}>Status: {syncStatus}</span>
      </div>

      {/* Add Expense Form */}
      <form onSubmit={handleAddExpense} style={{ display: 'flex', gap: '0.5rem', marginBottom: '1.5rem' }}>
        <input type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
        <select value={category} onChange={(e) => setCategory(e.target.value)}>
          <option value="Food">Food</option>
          <option value="Transport">Transport</option>
          <option value="Utilities">Utilities</option>
          <option value="Entertainment">Entertainment</option>
        </select>
        <input
          type="text"
          placeholder="Description"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          required
        />
        <input
          type="number"
          step="0.01"
          placeholder="Amount"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          required
        />
        <button type="submit">Add</button>
      </form>

      {/* Filters */}
      <div style={{ marginBottom: '1rem', display: 'flex', gap: '1rem' }}>
        <label>
          Year:{' '}
          <select value={selectedYear} onChange={(e) => setSelectedYear(e.target.value)}>
            <option value="All">All Years</option>
            {availableYears.map((yr) => (
              <option key={yr} value={yr}>{yr}</option>
            ))}
          </select>
        </label>

        <label>
          Month:{' '}
          <select value={selectedMonth} onChange={(e) => setSelectedMonth(e.target.value)}>
            <option value="All">All Months</option>
            {Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(2, '0')).map((m) => (
              <option key={m} value={m}>{m}</option>
            ))}
          </select>
        </label>
      </div>

      {/* Expense Table */}
      <table border={1} cellPadding={8} style={{ width: '100%', borderCollapse: 'collapse' }}>
        <thead>
          <tr>
            <th>Date (Y-M-D)</th>
            <th>Category</th>
            <th>Description</th>
            <th>Amount</th>
            <th>Action</th>
          </tr>
        </thead>
        <tbody>
          {filteredExpenses.map((exp) => (
            <tr key={exp.id}>
              <td>{exp.date}</td>
              <td>{exp.category}</td>
              <td>{exp.description}</td>
              <td>${exp.amount.toFixed(2)}</td>
              <td>
                <button onClick={() => handleDelete(exp.id)}>Delete</button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}