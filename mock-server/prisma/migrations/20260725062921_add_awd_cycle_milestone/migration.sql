-- CreateTable
CREATE TABLE "AwdCycle" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "plotId" TEXT NOT NULL,
    "seasonId" TEXT NOT NULL,
    "cycleNumber" INTEGER NOT NULL,
    "phase" TEXT NOT NULL,
    "startTime" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "endTime" DATETIME,
    "minWaterLevelCm" REAL,
    "maxWaterLevelCm" REAL,
    "waterManagementCategory" TEXT,
    "sfWApplied" REAL,
    "status" TEXT NOT NULL DEFAULT 'active'
);

-- CreateTable
CREATE TABLE "Milestone" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "seasonId" TEXT NOT NULL,
    "milestoneType" TEXT NOT NULL,
    "recordedDate" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "waterLevelCm" REAL,
    "co2Ppm" REAL,
    "ch4Ppm" REAL,
    "soilMoisturePct" REAL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);
