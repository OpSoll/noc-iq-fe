'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMemo, useRef, useState, useCallback, useId } from 'react';

import {
  bulkImportOutages,
  downloadImportErrorsCSV,
} from '@/services/bulkImportService';
import type {
  BulkImportResult,
  ImportValidationError,
} from '@/types/bulkImport';

import {
  ColumnMapper,
  applyColumnMapping,
  autoDetectMapping,
  missingRequiredFields,
  type ColumnFieldSpec,
  type ColumnMapping,
} from './ColumnMapper';
import { ACCEPTED_EXTENSIONS, DropZone, validateImportFile } from './DropZone';
import { detectDuplicateRows, DuplicateDetector } from './DuplicateDetector';
import { ImportProgress, type ImportProgressState } from './ImportProgress';
import { ImportSummaryModal } from './ImportSummaryModal';
import { buildImportSummary } from '@/lib/importSummary';
import { SampleDownload } from './SampleDownload';
import { ValidationPreview } from './ValidationPreview';
import { TimezoneSelector } from './TimezoneSelector';
import {
  ImportHistoryDrawer,
  type ImportHistoryJob,
} from './ImportHistoryDrawer';
import type { SourceTimezone } from '@/lib/timezoneConvert';
import {
  convertRowTimestampsToUtc,
  convertTimestampToUtc,
} from '@/lib/timezoneConvert';
import { parseCsvSync } from '@/lib/csvParseClient';

// ─── Constants ───────────────────────────────────────────────────────────────
const MAX_PREVIEW_ROWS = 100;

const REQUIRED_FIELDS = ['service_id', 'start_time', 'end_time'] as const;

/** Schema the wizard maps incoming columns onto (mirrors REQUIRED_FIELDS). */
const SCHEMA_FIELDS: ColumnFieldSpec[] = [
  { id: 'service_id', label: 'Service ID', required: true },
  { id: 'start_time', label: 'Start Time', required: true },
  { id: 'end_time', label: 'End Time', required: true },
];

type AcceptedExtension = (typeof ACCEPTED_EXTENSIONS)[number];

// ─── Types ───────────────────────────────────────────────────────────────────
interface PreviewState {
  headers: string[];
  rows: string[][];
  warnings: ImportValidationError[];
  errors: ImportValidationError[];
  totalRows: number; // Added: track total for "showing X of Y" messaging
}

type UploadStatus = 'idle' | 'uploading' | 'success' | 'error' | 'cancelled';

// ─── CSV Parsing ─────────────────────────────────────────────────────────────
interface ParsedCSV {
  headers: string[];
  rows: string[][];
  totalRows: number;
}

function parseCSV(text: string): ParsedCSV {
  const lines = text
    .trim()
    .split(/\r?\n/)
    .filter((line) => line.trim().length > 0);

  if (lines.length === 0) {
    return { headers: [], rows: [], totalRows: 0 };
  }

  // Robust CSV parsing: handles quoted fields containing commas
  const parseLine = (line: string): string[] => {
    const result: string[] = [];
    let current = '';
    let inQuotes = false;

    for (let i = 0; i < line.length; i++) {
      const char = line[i];
      const nextChar = line[i + 1];

      if (char === '"') {
        if (inQuotes && nextChar === '"') {
          current += '"';
          i++; // Skip escaped quote
        } else {
          inQuotes = !inQuotes;
        }
      } else if (char === ',' && !inQuotes) {
        result.push(current.trim());
        current = '';
      } else {
        current += char;
      }
    }
    result.push(current.trim());
    return result;
  };

  const headers = parseLine(lines[0]).map((h) => h.replace(/^"|"$/g, ''));
  const allRows = lines.slice(1).map(parseLine);

  return {
    headers,
    rows: allRows.slice(0, MAX_PREVIEW_ROWS),
    totalRows: allRows.length,
  };
}

// ─── Validation ──────────────────────────────────────────────────────────────
function parseTimestamp(
  dateString: string,
  sourceTimezone: SourceTimezone
): Date | null {
  try {
    const date = new Date(convertTimestampToUtc(dateString, sourceTimezone));
    return Number.isNaN(date.getTime()) ? null : date;
  } catch {
    return null;
  }
}

function validateCSV(
  headers: string[],
  rows: string[][],
  sourceTimezone: SourceTimezone
): ImportValidationError[] {
  const errors: ImportValidationError[] = [];

  const missing = REQUIRED_FIELDS.filter((f) => !headers.includes(f));
  if (missing.length > 0) {
    errors.push({
      message: `Missing required columns: ${missing.join(', ')}`,
      field: missing.join(', '),
    });
  }

  rows.forEach((row, i) => {
    if (row.length !== headers.length) {
      errors.push({
        row: i + 2,
        message: `Column count mismatch (expected ${headers.length}, got ${row.length})`,
      });
    }

    // Validate required fields have values and correct formats
    REQUIRED_FIELDS.forEach((field) => {
      const colIndex = headers.indexOf(field);
      if (colIndex !== -1) {
        if (!row[colIndex] || row[colIndex].trim() === '') {
          errors.push({
            row: i + 2,
            field,
            message: `Required field "${field}" is empty`,
          });
        } else if (field === 'start_time' || field === 'end_time') {
          if (!parseTimestamp(row[colIndex], sourceTimezone)) {
            errors.push({
              row: i + 2,
              field,
              message: `Invalid date format for "${field}"`,
            });
          }
        }
      }
    });

    // Check if end_time is after start_time
    const startTimeIndex = headers.indexOf('start_time');
    const endTimeIndex = headers.indexOf('end_time');
    const startTime =
      startTimeIndex !== -1
        ? parseTimestamp(row[startTimeIndex], sourceTimezone)
        : null;
    const endTime =
      endTimeIndex !== -1
        ? parseTimestamp(row[endTimeIndex], sourceTimezone)
        : null;
    if (startTime && endTime) {
      if (startTime >= endTime) {
        errors.push({
          row: i + 2,
          field: 'end_time',
          message: 'End time must be after start time',
        });
      }
    }
  });

  return errors;
}

function validateJSON(text: string): {
  errors: ImportValidationError[];
  parsed?: Record<string, unknown>[];
} {
  const errors: ImportValidationError[] = [];
  let parsed: unknown;

  try {
    parsed = JSON.parse(text);
  } catch (e) {
    const message =
      e instanceof SyntaxError
        ? `Invalid JSON: ${e.message}`
        : 'Invalid JSON: could not parse file.';
    errors.push({ message });
    return { errors };
  }

  if (!Array.isArray(parsed)) {
    errors.push({ message: 'JSON must be an array of outage records.' });
    return { errors };
  }

  if (parsed.length === 0) {
    errors.push({ message: 'JSON array is empty.' });
    return { errors };
  }

  const records = parsed as Record<string, unknown>[];

  records.slice(0, MAX_PREVIEW_ROWS).forEach((item, i) => {
    if (item === null || typeof item !== 'object') {
      errors.push({
        row: i + 1,
        message: `Item ${i + 1} is not a valid object`,
      });
      return;
    }

    REQUIRED_FIELDS.forEach((field) => {
      if (item[field] == null || item[field] === '') {
        errors.push({
          row: i + 1,
          field,
          message: `Missing required field "${field}"`,
        });
      }
    });
  });

  return { errors, parsed: records };
}

// ─── Parsing ─────────────────────────────────────────────────────────────────

/**
 * Raw parse result kept in component state, so a column mapping change never
 * has to re-read the file from disk.
 */
interface ParsedFile {
  kind: 'csv' | 'json';
  headers: string[];
  rows: string[][];
  totalRows: number;
  /** Format level errors (malformed JSON, non-object items, ...). */
  errors: ImportValidationError[];
}

async function parseImportFile(file: File): Promise<ParsedFile> {
  const text = await file.text();
  const ext = file.name
    .slice(file.name.lastIndexOf('.'))
    .toLowerCase() as AcceptedExtension;

  if (ext === '.csv' || file.type === 'text/csv') {
    const { headers, rows, totalRows } = parseCSV(text);
    return { kind: 'csv', headers, rows, totalRows, errors: [] };
  }

  const { errors, parsed } = validateJSON(text);

  if (errors.length > 0 || !parsed) {
    return { kind: 'json', headers: [], rows: [], totalRows: 0, errors };
  }

  const headers = parsed.length > 0 ? Object.keys(parsed[0]) : [];
  const rows = parsed
    .slice(0, MAX_PREVIEW_ROWS)
    .map((r) => headers.map((h) => String(r[h] ?? '')));

  return {
    kind: 'json',
    headers,
    rows,
    totalRows: parsed.length,
    errors,
  };
}

// ─── Preview Builder ─────────────────────────────────────────────────────────

/**
 * Pure projection of a parsed file onto the preview state. The column mapping
 * is applied before validation, which is what lets a CSV with non-standard
 * headers (e.g. `Start Time`) satisfy `validateCSV`. JSON records are already
 * keyed by the schema field names, so they skip both the mapping and the
 * CSV-specific validation.
 */
function buildPreview(
  parsed: ParsedFile,
  mapping: ColumnMapping,
  sourceTimezone: SourceTimezone
): PreviewState {
  const isCsv = parsed.kind === 'csv';
  const mapped = isCsv
    ? applyColumnMapping(parsed.headers, parsed.rows, mapping)
    : { headers: parsed.headers, rows: parsed.rows };

  const errors = isCsv
    ? validateCSV(mapped.headers, mapped.rows, sourceTimezone)
    : parsed.errors;
  const warnings: ImportValidationError[] = [];

  if (isCsv && parsed.totalRows === 0 && errors.length === 0) {
    warnings.push({ message: 'File has a header row but no data rows.' });
  }

  if (parsed.totalRows > MAX_PREVIEW_ROWS) {
    const unit = isCsv ? 'rows' : 'records';

    warnings.push({
      message: `Showing ${MAX_PREVIEW_ROWS} of ${parsed.totalRows} total ${unit}.`,
    });
  }

  return {
    headers: mapped.headers,
    rows: mapped.rows,
    errors,
    warnings,
    totalRows: parsed.totalRows,
  };
}

// ─── Components ──────────────────────────────────────────────────────────────

function Alert({
  type,
  title,
  children,
  onDismiss,
}: {
  type: 'error' | 'warning' | 'success';
  title?: string;
  children: React.ReactNode;
  onDismiss?: () => void;
}) {
  const styles = {
    error: 'border-red-200 bg-red-50 text-red-700',
    warning: 'border-yellow-200 bg-yellow-50 text-yellow-700',
    success: 'border-green-200 bg-green-50 text-green-700',
  };

  const icon = {
    error: (
      <svg
        className="h-4 w-4"
        fill="none"
        viewBox="0 0 24 24"
        stroke="currentColor"
      >
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={2}
          d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
        />
      </svg>
    ),
    warning: (
      <svg
        className="h-4 w-4"
        fill="none"
        viewBox="0 0 24 24"
        stroke="currentColor"
      >
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={2}
          d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"
        />
      </svg>
    ),
    success: (
      <svg
        className="h-4 w-4"
        fill="none"
        viewBox="0 0 24 24"
        stroke="currentColor"
      >
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={2}
          d="M5 13l4 4L19 7"
        />
      </svg>
    ),
  };

  return (
    <div
      className={`relative rounded-lg border p-3 ${styles[type]}`}
      role="alert"
    >
      <div className="flex items-start gap-2">
        {icon[type]}
        <div className="flex-1">
          {title && <p className="text-sm font-semibold">{title}</p>}
          <div className={title ? 'mt-0.5' : ''}>{children}</div>
        </div>
        {onDismiss && (
          <button
            onClick={onDismiss}
            className="ml-auto -mr-1 -mt-1 p-1 hover:opacity-70 transition-opacity"
            aria-label="Dismiss"
          >
            <svg
              className="h-3 w-3"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M6 18L18 6M6 6l12 12"
              />
            </svg>
          </button>
        )}
      </div>
    </div>
  );
}

function ValidationList({ errors }: { errors: ImportValidationError[] }) {
  return (
    <ul className="space-y-1">
      {errors.map((e, i) => (
        <li key={`${e.row}-${e.field}-${i}`} className="text-xs">
          {e.row != null && (
            <span className="font-semibold">Row {e.row}: </span>
          )}
          {e.field && <span className="font-semibold">[{e.field}] </span>}
          <span>{e.message}</span>
        </li>
      ))}
    </ul>
  );
}

// ─── Main Component ──────────────────────────────────────────────────────────
export default function BulkImportView() {
  const router = useRouter();
  const abortRef = useRef<AbortController | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const [file, setFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [parsed, setParsed] = useState<ParsedFile | null>(null);
  const [mapping, setMapping] = useState<ColumnMapping>({});
  const [mappingConfirmed, setMappingConfirmed] = useState(false);
  const [status, setStatus] = useState<UploadStatus>('idle');
  const [progress, setProgress] = useState(0);
  const [result, setResult] = useState<BulkImportResult | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [showValidationTable, setShowValidationTable] = useState(false);
  const [excludeDuplicates, setExcludeDuplicates] = useState(true);
  const [importProgress, setImportProgress] = useState<ImportProgressState>({
    phase: 'idle',
    percent: 0,
    processed: 0,
    total: 0,
  });
  const [sourceTimezone, setSourceTimezone] = useState<SourceTimezone>('UTC');
  const [historyOpen, setHistoryOpen] = useState(false);
  const [importHistory, setImportHistory] = useState<ImportHistoryJob[]>([]);
  // Closes #632: the completion modal is dismissed independently of the
  // on-page result card, which stays as the persistent record of the import.
  const [importSummaryOpen, setImportSummaryOpen] = useState(false);

  const id = useId();
  const fileInputId = `file-input-${id}`;

  // ─── Derived State ─────────────────────────────────────────────────────────
  // Inline cell edits are layered on top of the derived preview rather than
  // written back into `parsed`: writing them back would re-apply the column
  // mapping on the next render and mangle rows that are already mapped.
  const [previewEdits, setPreviewEdits] = useState<{
    rows?: string[][];
    errors?: ImportValidationError[];
  }>({});

  const preview = useMemo(() => {
    if (!parsed) return null;
    const derived = buildPreview(parsed, mapping, sourceTimezone);
    return {
      ...derived,
      rows: previewEdits.rows ?? derived.rows,
      errors: previewEdits.errors ?? derived.errors,
    };
  }, [parsed, mapping, previewEdits, sourceTimezone]);

  const missingFields = useMemo(
    () => missingRequiredFields(SCHEMA_FIELDS, mapping),
    [mapping]
  );

  // ─── File Handling ─────────────────────────────────────────────────────────
  const handleFile = useCallback(async (nextFile: File) => {
    // Defence in depth: DropZone already validated, but the file could be
    // handed over by another entry point later on.
    const check = validateImportFile(nextFile);
    if (!check.ok) {
      setFileError(check.message);
      setFile(null);
      setParsed(null);
      return;
    }

    setFileError(null);
    setFile(nextFile);
    setResult(null);
    setSubmitError(null);
    setStatus('idle');
    setMappingConfirmed(false);
    setMapping({});

    try {
      const next = await parseImportFile(nextFile);
      setParsed(next);
      setPreviewEdits({});
      setMapping(autoDetectMapping(next.headers, SCHEMA_FIELDS));
    } catch (err) {
      setFileError('Failed to read file. Please check the file format.');
      // Drop the file as well: without a parse there is nothing to preview
      // and the upload must stay blocked until a new file is picked.
      setFile(null);
      setParsed(null);
    }
  }, []);

  const handleMappingChange = useCallback((next: ColumnMapping) => {
    setMapping(next);
  }, []);

  const handleMappingContinue = useCallback(() => {
    setMappingConfirmed(true);
  }, []);

  // ─── Drop Zone plumbing ────────────────────────────────────────────────────
  const handleFileSelected = useCallback(
    (nextFile: File) => void handleFile(nextFile),
    [handleFile]
  );

  /** Rebuild a CSV File excluding duplicate rows when the option is enabled (#631). */
  const buildUploadFile = useCallback(async (): Promise<File | null> => {
    if (!file || !parsed || parsed.kind !== 'csv') return file;
    const fullCsv = parseCsvSync(await file.text());
    const mapped = applyColumnMapping(fullCsv.headers, fullCsv.rows, mapping);
    const detection = excludeDuplicates
      ? detectDuplicateRows(mapped.headers, mapped.rows)
      : null;
    const escape = (cell: string) => {
      if (/[",\n\r]/.test(cell)) return `"${cell.replace(/"/g, '""')}"`;
      return cell;
    };
    const kept = mapped.rows
      .filter((_, index) => !detection?.excludedRowIndexes.has(index))
      .map((row) =>
        Object.fromEntries(
          mapped.headers.map((header, index) => [header, row[index] ?? ''])
        )
      );
    const converted = convertRowTimestampsToUtc(
      kept,
      ['start_time', 'end_time'].filter((field) =>
        mapped.headers.includes(field)
      ),
      sourceTimezone
    );
    const lines = [
      mapped.headers.map(escape).join(','),
      ...converted.map((row) =>
        mapped.headers.map((header) => escape(row[header] ?? '')).join(',')
      ),
    ];
    const blob = new Blob([lines.join('\n') + '\n'], {
      type: 'text/csv;charset=utf-8;',
    });
    return new File([blob], file.name, { type: file.type || 'text/csv' });
  }, [file, parsed, mapping, excludeDuplicates, sourceTimezone]);

  // ─── Submit ────────────────────────────────────────────────────────────────
  const handleSubmit = useCallback(async () => {
    if (!file || (preview && preview.errors.length > 0)) return;

    const totalRows = preview?.totalRows ?? 0;
    const controller = new AbortController();
    abortRef.current = controller;
    setStatus('uploading');
    setProgress(0);
    setSubmitError(null);
    setResult(null);
    setImportProgress({
      phase: 'uploading',
      percent: 0,
      processed: 0,
      total: totalRows,
    });

    try {
      const uploadFile = (await buildUploadFile()) ?? file;
      const uploadCheck = validateImportFile(uploadFile);
      if (!uploadCheck.ok) {
        setSubmitError(uploadCheck.message);
        setStatus('error');
        setImportProgress((s) => ({ ...s, phase: 'error' }));
        return;
      }
      const response = await bulkImportOutages(uploadFile, {
        signal: controller.signal,
        onProgress: (pct) => {
          setProgress(pct);
          const processed =
            totalRows > 0 ? Math.round((pct / 100) * totalRows) : 0;
          setImportProgress({
            phase: pct >= 100 ? 'processing' : 'uploading',
            percent: pct,
            processed,
            total: totalRows,
          });
        },
      });

      setResult(response);
      setImportProgress({
        phase: response.errors.length > 0 ? 'error' : 'success',
        percent: 100,
        processed: totalRows,
        total: totalRows,
        summary: {
          total: totalRows,
          imported: response.imported,
          failed: response.errors.length,
          skipped: response.skipped,
        },
      });
      setFile(null);
      setParsed(null);
      setStatus('success');
      setImportSummaryOpen(true);
    } catch (err: unknown) {
      if (
        (err as { name?: string }).name === 'CanceledError' ||
        (err as { name?: string }).name === 'AbortError'
      ) {
        setStatus('cancelled');
        setImportProgress((s) => ({ ...s, phase: 'cancelled' }));
      } else if (err instanceof Error) {
        setSubmitError(err.message || 'Upload failed. Please try again.');
        setStatus('error');
        setImportProgress((s) => ({ ...s, phase: 'error' }));
      } else {
        setSubmitError('Upload failed. Please try again.');
        setStatus('error');
        setImportProgress((s) => ({ ...s, phase: 'error' }));
      }
    } finally {
      abortRef.current = null;
      if (status !== 'cancelled') {
        setProgress(0);
      }
    }
  }, [file, preview, status, buildUploadFile]);

  const handleCancel = useCallback(() => {
    abortRef.current?.abort();
    setStatus('cancelled');
    setProgress(0);
    setImportProgress((s) => ({ ...s, phase: 'cancelled' }));
  }, []);

  const handleReset = useCallback(() => {
    setFile(null);
    setFileError(null);
    setParsed(null);
    setPreviewEdits({});
    setMapping({});
    setMappingConfirmed(false);
    setResult(null);
    setSubmitError(null);
    setStatus('idle');
    setProgress(0);
    setExcludeDuplicates(true);
    setImportSummaryOpen(false);
    setImportProgress({ phase: 'idle', percent: 0, processed: 0, total: 0 });
    if (inputRef.current) inputRef.current.value = '';
  }, []);

  const hasBlockingErrors = (preview?.errors.length ?? 0) > 0;
  const isUploading = status === 'uploading';
  const isParsing = file !== null && parsed === null;
  const isProcessing = isUploading || isParsing;
  const isCsv = parsed?.kind === 'csv';
  const sampleTimestamps = useMemo(() => {
    if (!preview) return [];
    const indexes = ['start_time', 'end_time']
      .map((field) => preview.headers.indexOf(field))
      .filter((index) => index >= 0);
    return preview.rows
      .slice(0, 3)
      .flatMap((row) => indexes.map((index) => row[index] ?? ''))
      .filter(Boolean);
  }, [preview]);
  const showColumnMapper =
    isCsv && (!mappingConfirmed || missingFields.length > 0);
  const showMappingSummary =
    isCsv && mappingConfirmed && missingFields.length === 0;

  return (
    <div className="mx-auto max-w-2xl space-y-6 p-6">
      {/* Header */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-bold text-gray-800">
            Bulk Outage Import
          </h1>
          <Link
            href="/bulk-import/history"
            className="text-sm text-blue-600 hover:underline focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 rounded"
          >
            View history →
          </Link>
        </div>
        <p className="text-sm text-gray-500">
          Upload a{' '}
          <code className="rounded bg-gray-100 px-1 py-0.5 text-xs">.csv</code>{' '}
          or{' '}
          <code className="rounded bg-gray-100 px-1 py-0.5 text-xs">.json</code>{' '}
          file to create outages in one pass.
        </p>
        <div className="pt-1 flex flex-wrap items-center gap-3">
          <SampleDownload />
          <button
            type="button"
            className="text-sm text-blue-600 hover:underline"
            onClick={() => setHistoryOpen(true)}
          >
            Import history
          </button>
        </div>
        <TimezoneSelector
          value={sourceTimezone}
          onChange={(timezone) => {
            setSourceTimezone(timezone);
            setPreviewEdits({});
          }}
          sampleTimestamps={sampleTimestamps}
        />
      </div>

      <ImportHistoryDrawer
        isOpen={historyOpen}
        onClose={() => setHistoryOpen(false)}
        jobs={importHistory}
      />

      {/* Drop Zone */}
      <DropZone
        onFileSelected={handleFileSelected}
        onError={setFileError}
        disabled={isProcessing}
      />

      {/* File Error */}
      {fileError && (
        <Alert type="error" onDismiss={() => setFileError(null)}>
          {fileError}
        </Alert>
      )}

      {/* File Info */}
      {file && !result && (
        <div className="flex items-center justify-between rounded-lg border bg-white px-4 py-3 text-sm text-gray-700 shadow-sm">
          <div className="flex items-center gap-2 min-w-0">
            <svg
              className="h-4 w-4 flex-shrink-0 text-gray-400"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
              />
            </svg>
            <span className="font-medium truncate">{file.name}</span>
            <span className="text-xs text-gray-400 flex-shrink-0">
              ({(file.size / 1024).toFixed(1)} KB)
            </span>
          </div>
          {!isProcessing && (
            <button
              onClick={handleReset}
              className="ml-2 p-1 text-gray-400 hover:text-red-500 transition-colors rounded focus:outline-none focus:ring-2 focus:ring-red-500"
              aria-label="Remove file"
            >
              <svg
                className="h-4 w-4"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M6 18L18 6M6 6l12 12"
                />
              </svg>
            </button>
          )}
        </div>
      )}

      {/* Column Mapping Wizard */}
      {showColumnMapper && parsed && (
        <ColumnMapper
          headers={parsed.headers}
          fields={SCHEMA_FIELDS}
          mapping={mapping}
          onMappingChange={handleMappingChange}
          onContinue={handleMappingContinue}
        />
      )}

      {/* Column Mapping (confirmed) */}
      {showMappingSummary && (
        <div className="flex items-center justify-between rounded-lg border bg-white px-4 py-3">
          <p className="text-xs text-gray-500">
            Column mapping confirmed for{' '}
            {SCHEMA_FIELDS.length - missingFields.length} of{' '}
            {SCHEMA_FIELDS.length} columns
          </p>
          <button
            type="button"
            onClick={() => setMappingConfirmed(false)}
            className="text-xs font-medium text-blue-600 hover:underline focus:outline-none focus:ring-2 focus:ring-blue-500 rounded px-1"
          >
            Change mapping
          </button>
        </div>
      )}

      {/* Validation & Preview */}
      {preview && !result && (
        <div className="space-y-3">
          {/* Errors */}
          {preview.errors.length > 0 && (
            <Alert type="error">
              <p className="font-semibold">
                {preview.errors.length} validation error
                {preview.errors.length > 1 ? 's' : ''} found
              </p>
              {/* Issue #1009: download the failed rows so they can be fixed and re-imported. */}
              <button
                type="button"
                onClick={() => downloadImportErrorsCSV(preview.errors)}
                className="mt-1 text-xs text-blue-600 hover:underline focus:outline-none focus:ring-2 focus:ring-blue-500 rounded px-1"
                data-testid="download-validation-errors"
              >
                Download errors (CSV)
              </button>
              <div className="mt-2 max-h-48 overflow-y-auto">
                <ValidationList errors={preview.errors} />
              </div>
            </Alert>
          )}

          {/* Table + inline edit (issue #628) + duplicate detection (issue #631) */}
          {preview.rows.length > 0 && (
            <div className="space-y-3">
              <DuplicateDetector
                headers={preview.headers}
                rows={preview.rows}
                excludeDuplicates={excludeDuplicates}
                onExcludeDuplicatesChange={setExcludeDuplicates}
              />
              {(showValidationTable || preview.errors.length > 0) && (
                <ValidationPreview
                  headers={preview.headers}
                  rows={preview.rows}
                  errors={preview.errors}
                  sourceTimezone={sourceTimezone}
                  excludedRowIndexes={
                    excludeDuplicates
                      ? detectDuplicateRows(preview.headers, preview.rows)
                          .excludedRowIndexes
                      : undefined
                  }
                  onRowsChange={(rows) =>
                    setPreviewEdits((prev) => ({ ...prev, rows }))
                  }
                  onErrorsChange={(errors) =>
                    setPreviewEdits((prev) => ({ ...prev, errors }))
                  }
                />
              )}
            </div>
          )}

          {/* Warnings */}
          {preview.warnings.length > 0 && (
            <Alert type="warning" title="Warnings">
              <ul className="space-y-0.5">
                {preview.warnings.map((w, i) => (
                  <li key={i} className="text-xs">
                    {w.message}
                  </li>
                ))}
              </ul>
            </Alert>
          )}
        </div>
      )}

      {/* Actions */}
      <div className="space-y-2">
        {isUploading ? (
          <>
            <div
              className="w-full rounded-full bg-gray-200 h-2 overflow-hidden"
              role="progressbar"
              aria-valuenow={progress}
              aria-valuemin={0}
              aria-valuemax={100}
            >
              <div
                className="h-2 rounded-full bg-blue-600 transition-all duration-200 ease-out"
                style={{ width: `${progress}%` }}
              />
            </div>
            <div className="flex items-center justify-between">
              <span
                role="status"
                aria-live="polite"
                aria-atomic="true"
                data-testid="bulk-import-progress-status"
                className="text-xs text-gray-500"
              >
                {progress}% uploaded
              </span>
              <button
                onClick={handleCancel}
                className="text-xs text-red-500 hover:underline focus:outline-none focus:ring-2 focus:ring-red-500 rounded px-1"
              >
                Cancel
              </button>
            </div>
          </>
        ) : (
          <button
            onClick={() => void handleSubmit()}
            disabled={
              !file ||
              hasBlockingErrors ||
              missingFields.length > 0 ||
              isProcessing
            }
            className="w-full rounded-lg bg-blue-600 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-blue-600"
          >
            Upload File
          </button>
        )}
      </div>

      {/* Submit Error */}
      {submitError && (
        <Alert type="error" onDismiss={() => setSubmitError(null)}>
          {submitError}
        </Alert>
      )}

      {/* Closes #632: notify the operator as soon as the import finishes. */}
      {result && (
        <ImportSummaryModal
          open={importSummaryOpen}
          summary={buildImportSummary(result)}
          errors={result.errors}
          onClose={() => setImportSummaryOpen(false)}
          onViewOutages={() => router.push('/outages')}
        />
      )}

      {/* Success Result */}
      {result && (
        <div className="space-y-4 rounded-xl border bg-white p-5 shadow-sm animate-in fade-in slide-in-from-bottom-2 duration-300">
          <div className="flex items-center gap-2">
            <div className="h-8 w-8 rounded-full bg-green-100 flex items-center justify-center">
              <svg
                className="h-4 w-4 text-green-600"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M5 13l4 4L19 7"
                />
              </svg>
            </div>
            <h2 className="text-base font-semibold text-gray-700">
              Import Summary
            </h2>
          </div>

          <div className="grid grid-cols-3 gap-4">
            <div className="rounded-lg bg-green-50 p-4 text-center">
              <p className="text-2xl font-bold text-green-700">
                {result.imported}
              </p>
              <p className="text-xs text-green-600">Imported</p>
            </div>
            <div className="rounded-lg bg-yellow-50 p-4 text-center">
              <p className="text-2xl font-bold text-yellow-700">
                {result.skipped}
              </p>
              <p className="text-xs text-yellow-600">Skipped</p>
            </div>
            <div className="rounded-lg bg-red-50 p-4 text-center">
              <p className="text-2xl font-bold text-red-700">
                {result.errors.length}
              </p>
              <p className="text-xs text-red-600">Errors</p>
            </div>
          </div>

          {result.errors.length > 0 && (
            <div>
              <div className="mb-2 flex items-center justify-between">
                <p className="text-sm font-semibold text-red-600">
                  {result.errors.length} validation error
                  {result.errors.length > 1 ? 's' : ''}
                </p>
                <button
                  onClick={() => downloadImportErrorsCSV(result.errors)}
                  className="text-xs text-blue-600 hover:underline focus:outline-none focus:ring-2 focus:ring-blue-500 rounded px-1"
                >
                  Download report
                </button>
              </div>
              <ul className="max-h-48 space-y-1 overflow-y-auto rounded-lg bg-red-50 p-3">
                {result.errors.map((error, index) => (
                  <li
                    key={`${error.message}-${index}`}
                    className="text-xs text-red-700"
                  >
                    {error.row != null && (
                      <span className="font-semibold">Row {error.row}: </span>
                    )}
                    {error.field && (
                      <span className="font-semibold">[{error.field}] </span>
                    )}
                    {error.message}
                  </li>
                ))}
              </ul>
            </div>
          )}

          <button
            onClick={handleReset}
            className="w-full rounded-lg border border-gray-300 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors focus:outline-none focus:ring-2 focus:ring-gray-500"
          >
            Upload Another File
          </button>
        </div>
      )}
    </div>
  );
}
