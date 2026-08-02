-- CreateTable
CREATE TABLE "Plot" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "farmerUserId" TEXT NOT NULL,
    "deviceId" TEXT,
    "plotName" TEXT NOT NULL,
    "areaRai" REAL NOT NULL,
    "riceVariety" TEXT NOT NULL,
    "plantingMethod" TEXT NOT NULL,
    "waterSource" TEXT NOT NULL,
    "strawManagement" TEXT,
    "fertilizerType" TEXT,
    "fertilizerAmountKgPerRai" REAL,
    "baselineWaterMgmt" TEXT NOT NULL,
    "baselinePreSeasonWater" TEXT NOT NULL,
    "baselineOrganicMaterial" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Plot_deviceId_fkey" FOREIGN KEY ("deviceId") REFERENCES "Device" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Season" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "plotId" TEXT NOT NULL,
    "seasonName" TEXT NOT NULL,
    "seedDate" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "status" TEXT NOT NULL DEFAULT 'active',
    "currentAwdPhase" TEXT NOT NULL DEFAULT 'wetting',
    "currentWaterLevelCm" REAL NOT NULL DEFAULT 0,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Season_plotId_fkey" FOREIGN KEY ("plotId") REFERENCES "Plot" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "Plot_deviceId_key" ON "Plot"("deviceId");
