-- CreateTable
CREATE TABLE "user_games" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "platform" TEXT NOT NULL,
    "coverUrl" TEXT,
    "status" TEXT NOT NULL,
    "hoursPlayed" REAL NOT NULL,
    "completionPercentage" INTEGER NOT NULL,
    "notes" TEXT NOT NULL,
    "addedAt" DATETIME NOT NULL,
    "updatedAt" DATETIME NOT NULL
);

-- CreateIndex
CREATE INDEX "user_games_userId_idx" ON "user_games"("userId");
