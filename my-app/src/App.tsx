import React, { useState, useEffect, useCallback } from 'react';

declare global {
  interface Window {
    showSaveFilePicker: (options?: {
      suggestedName?: string;
      types?: Array<{
        description?: string;
        accept: Record<string, string[]>;
      }>;
    }) => Promise<FileSystemFileHandle>;
    showOpenFilePicker: (options?: {
      types?: Array<{
        description?: string;
        accept: Record<string, string[]>;
      }>;
      multiple?: boolean;
    }) => Promise<FileSystemFileHandle[]>;
  }
}

interface Expense {
  id: string;
  date: string; // YYYY-MM-DD
  category: string;
  description: string;
  amount: number;
}

export default function App() {
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [fileHandle, setFileHandle] = useState<FileSystemFileHandle | null>(null);
  const [fileName, setFileName] = useState<string>('');
  const [syncStatus, setSyncStatus] = useState<'idle' | 'saving' | 'synced' | 'error'>('idle');
  const [lastSynced, setLastSynced] = useState<string>('');

  // Form states
  const [date, setDate] = useState<string>(new Date().toISOString().split('T')[0]);
  const [category, setCategory] = useState<string>('Food');
  const [description, setDescription] = useState<string>('');
  const [amount, setAmount] = useState<string>('');

  // Filter states
  const [selectedYear, setSelectedYear] = useState<string>('All');
  const [selectedMonth, setSelectedMonth] = useState<string>('All');

  // Convert state array to CSV string
  const convertToCSV = (data: Expense[]): string => {
    const headers = ['ID', 'Year', 'Month', 'Day', 'FullDate', 'Category', 'Description', 'Amount'];
    const rows = data.map((item) => {
      const [year, month, day] = item.date.split('-');
      const safeDesc = `"${item.description.replace(/"/g, '""')}"`;
      return [item.id, year, month, day, item.date, item.category, safeDesc, item.amount].join(',');
    });
    return [headers.join(','), ...rows].join('\n');
  };

  // Parse existing CSV file when opening
  const parseCSV = (text: string): Expense[] => {
    const lines = text.trim().split('\n');
    if (lines.length <= 1) return [];
    return lines.slice(1).map((line) => {
      const match = line.match(/^([^,]+),([^,]+),([^,]+),([^,]+),([^,]+),([^,]+),"(.*)",([^,]+)$/);
      if (match) {
        return {
          id: match[1],
          date: match[5],
          category: match[6],
          description: match[7].replace(/""/g, '"'),
          amount: parseFloat(match[8]) || 0,
        };
      }
      const cols = line.split(',');
      return {
        id: cols[0] || crypto.randomUUID().slice(0, 8),
        date: cols[4] || new Date().toISOString().split('T')[0],
        category: cols[5] || 'Other',
        description: cols[6]?.replace(/^"|"$/g, '') || '',
        amount: parseFloat(cols[7]) || 0,
      };
    });
  };

  // Write CSV to disk
  const syncToDisk = useCallback(
    async (currentExpenses: Expense[]) => {
      if (!fileHandle) return;
      try {
        setSyncStatus('saving');
        const csvContent = convertToCSV(currentExpenses);
        const writable = await fileHandle.createWritable();
        await writable.write(csvContent);
        await writable.close();
        setSyncStatus('synced');
        setLastSynced(new Date().toLocaleTimeString());
      } catch (err) {
        console.error('Failed to write file:', err);
        setSyncStatus('error');
      }
    },
    [fileHandle]
  );

  useEffect(() => {
    if (fileHandle) {
      syncToDisk(expenses);
    }
  }, [expenses, fileHandle, syncToDisk]);

  // Create a brand new CSV file
  const handleCreateNewFile = async () => {
    try {
      const handle = await window.showSaveFilePicker({
        suggestedName: 'expenses.csv',
        types: [{ description: 'CSV Files', accept: { 'text/csv': ['.csv'] } }],
      });
      setFileHandle(handle);
      setFileName(handle.name);
      setSyncStatus('synced');
    } catch (err) {
      console.log('Cancelled:', err);
    }
  };

  // Open an existing CSV file and load its rows
  const handleOpenExistingFile = async () => {
    try {
      const [handle] = await window.showOpenFilePicker({
        types: [{ description: 'CSV Files', accept: { 'text/csv': ['.csv'] } }],
        multiple: false,
      });
      const file = await handle.getFile();
      const text = await file.text();
      const loadedExpenses = parseCSV(text);
      setExpenses(loadedExpenses);
      setFileHandle(handle);
      setFileName(handle.name);
      setSyncStatus('synced');
    } catch (err) {
      console.log('Cancelled:', err);
    }
  };

  const handleAddExpense = (e: React.FormEvent) => {
    e.preventDefault();
    if (!description.trim() || !amount || !date) return;

    const newExpense: Expense = {
      id: crypto.randomUUID().slice(0, 8),
      date,
      category,
      description: description.trim(),
      amount: parseFloat(amount),
    };

    setExpenses((prev) => [newExpense, ...prev]);
    setDescription('');
    setAmount('');
  };

  const handleDelete = (id: string) => {
    setExpenses((prev) => prev.filter((exp) => exp.id !== id));
  };

  const filteredExpenses = expenses.filter((exp) => {
    const [year, month] = exp.date.split('-');
    const matchYear = selectedYear === 'All' || year === selectedYear;
    const matchMonth = selectedMonth === 'All' || month === selectedMonth;
    return matchYear && matchMonth;
  });

  const totalAmount = filteredExpenses.reduce((sum, item) => sum + item.amount, 0);
  const availableYears = Array.from(new Set(expenses.map((e) => e.date.split('-')[0]))).sort().reverse();

  return (
    <div className="min-h-screen bg-stone-100 text-stone-800 py-10 px-4">
      <div className="max-w-4xl mx-auto space-y-6">
        {/* Header & CSV File Connection */}
        <div className="bg-white rounded-2xl shadow-sm border border-stone-200 p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-stone-900 tracking-tight">Expense Counter</h1>
            <p className="text-sm text-stone-500 mt-0.5">
              Real-time local CSV synchronization
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              onClick={handleCreateNewFile}
              className="px-4 py-2 rounded-lg bg-amber-800 hover:bg-amber-900 text-white text-sm font-medium transition cursor-pointer"
            >
              New CSV
            </button>
            <button
              onClick={handleOpenExistingFile}
              className="px-4 py-2 rounded-lg bg-stone-200 hover:bg-stone-300 text-stone-800 text-sm font-medium transition cursor-pointer"
            >
              Open Existing CSV
            </button>
          </div>
        </div>

        {/* Status Bar */}
        <div className="bg-white rounded-xl border border-stone-200 px-5 py-3 flex flex-wrap items-center justify-between gap-2 text-sm">
          <div className="flex items-center gap-2">
            <span
              className={`h-2.5 w-2.5 rounded-full ${syncStatus === 'synced'
                  ? 'bg-emerald-500'
                  : syncStatus === 'saving'
                    ? 'bg-amber-500 animate-pulse'
                    : syncStatus === 'error'
                      ? 'bg-red-500'
                      : 'bg-stone-300'
                }`}
            />
            <span className="font-medium text-stone-700">
              {fileName ? `Connected: ${fileName}` : 'No CSV file connected yet'}
            </span>
          </div>
          <span className="text-stone-500 text-xs">
            {syncStatus === 'synced' && lastSynced ? `Last saved at ${lastSynced}` : ''}
            {syncStatus === 'error' ? 'Write failed (close Excel if file is open)' : ''}
          </span>
        </div>

        {/* Add Expense Form */}
        <form
          onSubmit={handleAddExpense}
          className="bg-white rounded-2xl shadow-sm border border-stone-200 p-6 grid grid-cols-1 sm:grid-cols-12 gap-3"
        >
          <div className="sm:col-span-3">
            <label className="block text-xs font-medium text-stone-500 mb-1">Date</label>
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              required
              className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-700"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-stone-500 mb-1">Category</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-amber-700"
            >
              <option value="Food">Food</option>
              <option value="Transport">Transport</option>
              <option value="Utilities">Utilities</option>
              <option value="Shopping">Shopping</option>
              <option value="Entertainment">Entertainment</option>
              <option value="Other">Other</option>
            </select>
          </div>

          <div className="sm:col-span-4">
            <label className="block text-xs font-medium text-stone-500 mb-1">Description</label>
            <input
              type="text"
              placeholder="e.g., Lunch, Groceries"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              required
              className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-700"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-stone-500 mb-1">Amount</label>
            <input
              type="number"
              step="0.01"
              placeholder="0.00"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              required
              className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-700"
            />
          </div>

          <div className="sm:col-span-1 flex items-end">
            <button
              type="submit"
              className="w-full py-2 px-3 rounded-lg bg-stone-900 hover:bg-stone-800 text-white text-sm font-medium transition cursor-pointer"
            >
              Add
            </button>
          </div>
        </form>

        {/* Filters & Summary */}
        <div className="bg-white rounded-2xl shadow-sm border border-stone-200 overflow-hidden">
          <div className="p-5 border-b border-stone-200 flex flex-wrap items-center justify-between gap-4 bg-stone-50/70">
            <div className="flex items-center gap-3">
              <select
                value={selectedYear}
                onChange={(e) => setSelectedYear(e.target.value)}
                className="rounded-lg border border-stone-300 px-3 py-1.5 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-amber-700"
              >
                <option value="All">All Years</option>
                {availableYears.map((yr) => (
                  <option key={yr} value={yr}>
                    {yr}
                  </option>
                ))}
              </select>

              <select
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(e.target.value)}
                className="rounded-lg border border-stone-300 px-3 py-1.5 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-amber-700"
              >
                <option value="All">All Months</option>
                {Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(2, '0')).map((m) => (
                  <option key={m} value={m}>
                    Month {m}
                  </option>
                ))}
              </select>
            </div>

            <div className="text-right">
              <span className="text-xs uppercase tracking-wider text-stone-500 block">Filtered Total</span>
              <span className="text-xl font-bold text-stone-900">
                {totalAmount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </span>
            </div>
          </div>

          {/* Table */}
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-stone-200 text-xs font-semibold uppercase tracking-wider text-stone-500 bg-stone-50">
                  <th className="py-3.5 px-5">Date (Y-M-D)</th>
                  <th className="py-3.5 px-5">Category</th>
                  <th className="py-3.5 px-5">Description</th>
                  <th className="py-3.5 px-5 text-right">Amount</th>
                  <th className="py-3.5 px-5 text-center">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100 text-sm">
                {filteredExpenses.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-10 text-center text-stone-400">
                      No expenses recorded for this period.
                    </td>
                  </tr>
                ) : (
                  filteredExpenses.map((exp) => (
                    <tr key={exp.id} className="hover:bg-stone-50/80 transition">
                      <td className="py-3.5 px-5 font-mono text-xs text-stone-600">{exp.date}</td>
                      <td className="py-3.5 px-5">
                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-amber-100 text-amber-900">
                          {exp.category}
                        </span>
                      </td>
                      <td className="py-3.5 px-5 font-medium text-stone-800">{exp.description}</td>
                      <td className="py-3.5 px-5 text-right font-semibold text-stone-900">
                        {exp.amount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </td>
                      <td className="py-3.5 px-5 text-center">
                        <button
                          onClick={() => handleDelete(exp.id)}
                          className="text-xs font-medium text-red-600 hover:text-red-800 hover:underline cursor-pointer"
                        >
                          Delete
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}