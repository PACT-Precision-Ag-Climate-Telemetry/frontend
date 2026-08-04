-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_ThresholdConfig" (
    "id" TEXT NOT NULL PRIMARY KEY DEFAULT 'singleton',
    "floodMax" REAL NOT NULL,
    "soilSurface" REAL NOT NULL,
    "awdTarget" REAL NOT NULL,
    "criticalDry" REAL NOT NULL,
    "prepareBufferCm" REAL NOT NULL DEFAULT 5,
    "rainEffectivenessK" REAL NOT NULL DEFAULT 0.8,
    "updatedAt" DATETIME NOT NULL
);
INSERT INTO "new_ThresholdConfig" ("awdTarget", "criticalDry", "floodMax", "id", "prepareBufferCm", "soilSurface", "updatedAt") SELECT "awdTarget", "criticalDry", "floodMax", "id", "prepareBufferCm", "soilSurface", "updatedAt" FROM "ThresholdConfig";
DROP TABLE "ThresholdConfig";
ALTER TABLE "new_ThresholdConfig" RENAME TO "ThresholdConfig";
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
