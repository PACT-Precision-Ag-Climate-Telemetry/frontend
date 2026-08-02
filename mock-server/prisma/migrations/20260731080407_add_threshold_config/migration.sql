-- CreateTable
CREATE TABLE "ThresholdConfig" (
    "id" TEXT NOT NULL PRIMARY KEY DEFAULT 'singleton',
    "floodMax" REAL NOT NULL,
    "soilSurface" REAL NOT NULL,
    "awdTarget" REAL NOT NULL,
    "criticalDry" REAL NOT NULL,
    "prepareBufferCm" REAL NOT NULL DEFAULT 5,
    "updatedAt" DATETIME NOT NULL
);
