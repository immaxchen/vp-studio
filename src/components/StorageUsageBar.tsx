import React from 'react';
import { HardDrive, AlertTriangle, Ban } from 'lucide-react';
import { formatByteSize, StorageBreakdown } from '../utils/storageQuota';

interface StorageUsageBarProps {
  breakdown: StorageBreakdown;
  compact?: boolean;
  onManageBrowserStorage?: (initialTab?: 'slots' | 'data') => void;
}

export const StorageUsageBar: React.FC<StorageUsageBarProps> = ({
  breakdown,
  compact = false,
  onManageBrowserStorage,
}) => {
  const {
    limitBytes,
    resourcesBytes,
    embeddedMediaBytes,
    projectCodeBytes,
    otherSlotsBytes,
    otherBrowserDataBytes,
    totalUsedBytes,
    remainingBytes,
    usedPercent,
    isFull,
    status,
  } = breakdown;

  const clampedDisplayPct = Math.min(100, Math.max(0, usedPercent));
  const roundedPct = usedPercent < 1 && totalUsedBytes > 0 ? '< 1' : `${Math.round(usedPercent)}`;

  // Proportional segment widths that never overflow 100% total bar width
  const denom = Math.max(limitBytes, totalUsedBytes, 1);
  const pctOf = (bytes: number) => Math.max(0, (bytes / denom) * 100);

  const resPct = pctOf(resourcesBytes);
  const embPct = pctOf(embeddedMediaBytes);
  const otherPct = pctOf(otherSlotsBytes);
  const otherSitePct = pctOf(otherBrowserDataBytes);
  const codePct = pctOf(projectCodeBytes);

  const badgeClass =
    status === 'full'
      ? 'bg-red-100 text-red-700 border-red-300 dark:bg-red-500/20 dark:text-red-300 dark:border-red-500/40'
      : status === 'danger'
        ? 'bg-red-100 text-red-700 border-red-300 dark:bg-red-500/20 dark:text-red-300 dark:border-red-500/40'
        : status === 'warning'
          ? 'bg-amber-100 text-amber-800 border-amber-300 dark:bg-amber-500/20 dark:text-amber-300 dark:border-amber-500/40'
          : 'bg-blue-100 text-blue-700 border-blue-200 dark:bg-blue-500/20 dark:text-blue-300 dark:border-blue-500/40';

  if (compact) {
    const barColor =
      status === 'full' || status === 'danger'
        ? 'bg-red-500'
        : status === 'warning'
          ? 'bg-amber-500'
          : 'bg-blue-500';
    return (
      <div className="space-y-1">
        <div className="flex items-center justify-between text-[11px]">
          <span className="flex items-center gap-1 font-medium" style={{ color: 'var(--ide-text-muted)' }}>
            <HardDrive className="w-3 h-3" />
            <span>Save Space</span>
          </span>
          <span className="font-mono font-semibold">
            {formatByteSize(totalUsedBytes)} / {formatByteSize(limitBytes)} ({roundedPct}%)
          </span>
        </div>
        <div className="h-1.5 w-full rounded-full overflow-hidden bg-slate-200 dark:bg-slate-700">
          <div
            className={`h-full transition-all duration-300 ${barColor}`}
            style={{ width: `${clampedDisplayPct}%` }}
          />
        </div>
      </div>
    );
  }

  return (
    <div
      className="px-4 py-3 border-b space-y-2"
      style={{
        backgroundColor: 'var(--ide-surface)',
        borderColor: 'var(--ide-border-subtle)',
      }}
    >
      {/* Top row: Title + Usage summary + Percentage pill */}
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2">
          <HardDrive
            className={`w-4 h-4 flex-shrink-0 ${
              isFull
                ? 'text-red-500'
                : status === 'danger'
                  ? 'text-red-500'
                  : status === 'warning'
                    ? 'text-amber-500'
                    : 'text-blue-500'
            }`}
          />
          <span className="text-xs font-semibold">Browser Save Space</span>
          <span className="text-xs" style={{ color: 'var(--ide-text-muted)' }}>
            <strong>{formatByteSize(totalUsedBytes)}</strong> of {formatByteSize(limitBytes)} used
            {' • '}
            {isFull ? (
              <span className="text-red-600 dark:text-red-400 font-semibold">0 B left</span>
            ) : (
              <span>{formatByteSize(remainingBytes)} free</span>
            )}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          {onManageBrowserStorage && (
            <button
              type="button"
              onClick={() =>
                onManageBrowserStorage(
                  otherSlotsBytes === 0 && otherBrowserDataBytes > 0 ? 'data' : 'slots'
                )
              }
              title="Manage Browser Storage (saved projects & browser data)"
              className="text-[11px] font-medium px-2.5 py-0.5 rounded-full border hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer transition-colors"
              style={{ borderColor: 'var(--ide-border)', color: 'var(--ide-text)' }}
            >
              Manage
            </button>
          )}
          <span
            className={`text-[11px] font-semibold px-2 py-0.5 rounded-full border ${badgeClass}`}
          >
            {isFull ? `Storage Full (${Math.round(usedPercent)}%)` : `${roundedPct}% used`}
          </span>
        </div>
      </div>

      {/* Google Drive-style Segmented Progress Bar */}
      <div
        className="h-2.5 w-full rounded-full overflow-hidden flex bg-slate-200 dark:bg-slate-700/80"
        role="progressbar"
        aria-valuenow={Math.round(clampedDisplayPct)}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label="Browser save space used"
      >
        {resourcesBytes > 0 && (
          <div
            title={`Project Resources: ${formatByteSize(resourcesBytes)}`}
            className={`h-full transition-all duration-300 ${
              isFull ? 'bg-red-500' : 'bg-blue-500'
            }`}
            style={{ width: `${Math.max(resPct, 0.8)}%` }}
          />
        )}
        {embeddedMediaBytes > 0 && (
          <div
            title={`Embedded Image/Sound controls: ${formatByteSize(embeddedMediaBytes)}`}
            className="h-full transition-all duration-300 bg-fuchsia-500"
            style={{ width: `${Math.max(embPct, 0.8)}%` }}
          />
        )}
        {otherSlotsBytes > 0 && (
          <div
            title={`Other Saved Projects in Browser: ${formatByteSize(otherSlotsBytes)}`}
            className="h-full transition-all duration-300 bg-amber-500"
            style={{ width: `${Math.max(otherPct, 0.8)}%` }}
          />
        )}
        {otherBrowserDataBytes > 0 && (
          <div
            title={`Other App/Site Browser Data (e.g. Storage controls or sibling pages on this domain): ${formatByteSize(otherBrowserDataBytes)}`}
            className="h-full transition-all duration-300 bg-sky-400"
            style={{ width: `${Math.max(otherSitePct, 0.5)}%` }}
          />
        )}
        {projectCodeBytes > 0 && (
          <div
            title={`Code & Forms: ${formatByteSize(projectCodeBytes)}`}
            className="h-full transition-all duration-300 bg-slate-400 dark:bg-slate-500"
            style={{ width: `${Math.max(codePct, 0.5)}%` }}
          />
        )}
      </div>

      {/* Color-coded Legend */}
      <div className="flex items-center flex-wrap gap-x-4 gap-y-1 text-[11px]" style={{ color: 'var(--ide-text-muted)' }}>
        <span className="inline-flex items-center gap-1.5">
          <span className={`w-2 h-2 rounded-full ${isFull ? 'bg-red-500' : 'bg-blue-500'}`} />
          <span>Resources: {formatByteSize(resourcesBytes)}</span>
        </span>
        {embeddedMediaBytes > 0 && (
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-fuchsia-500" />
            <span>Embedded Image/Sound: {formatByteSize(embeddedMediaBytes)}</span>
          </span>
        )}
        {otherSlotsBytes > 0 && (
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-amber-500" />
            <span>Other Saved Projects: {formatByteSize(otherSlotsBytes)}</span>
          </span>
        )}
        {otherBrowserDataBytes > 0 && (
          <span
            className="inline-flex items-center gap-1.5"
            title="Data stored by app Storage controls (vp_app_*) or other pages sharing this browser domain"
          >
            <span className="w-2 h-2 rounded-full bg-sky-400" />
            <span>Other Browser Data: {formatByteSize(otherBrowserDataBytes)}</span>
          </span>
        )}
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2 h-2 rounded-full bg-slate-400 dark:bg-slate-500" />
          <span>Code &amp; Forms: {formatByteSize(projectCodeBytes)}</span>
        </span>
      </div>

      {/* Contextual guidance banner when full or nearly full */}
      {isFull ? (
        <div className="px-3 py-2 rounded-lg bg-red-50 text-red-800 border border-red-200 dark:bg-red-500/15 dark:text-red-200 dark:border-red-500/40 text-xs flex items-start gap-2">
          <Ban className="w-4 h-4 flex-shrink-0 mt-0.5 text-red-500" />
          <span>
            <strong>Storage space is full!</strong> Uploading new files is disabled. Delete unused resources or old saved projects in <strong>Projects</strong> to free up space.
          </span>
        </div>
      ) : status === 'danger' || status === 'warning' ? (
        <div className="px-3 py-1.5 rounded-lg bg-amber-50 text-amber-900 border border-amber-200 dark:bg-amber-500/15 dark:text-amber-200 dark:border-amber-500/40 text-[11px] flex items-center gap-2">
          <AlertTriangle className="w-3.5 h-3.5 flex-shrink-0 text-amber-500" />
          <span>
            Browser save space is getting full ({roundedPct}% used). Keep images/sounds small or use auto-optimization when uploading.
          </span>
        </div>
      ) : null}
    </div>
  );
};
