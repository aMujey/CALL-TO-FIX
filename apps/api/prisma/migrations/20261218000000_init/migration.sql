-- CreateTable
CREATE TABLE `Business` (
    `id` CHAR(36) NOT NULL,
    `slug` VARCHAR(191) NOT NULL,
    `name` TEXT NOT NULL,
    `legalName` TEXT NULL,
    `tagline` TEXT NULL,
    `logoUrl` TEXT NULL,
    `email` TEXT NULL,
    `phone` TEXT NULL,
    `whatsapp` TEXT NULL,
    `address` TEXT NULL,
    `mapUrl` TEXT NULL,
    `timezone` TEXT NOT NULL DEFAULT 'Indian/Maldives',
    `currency` TEXT NOT NULL DEFAULT 'MVR',
    `currencies` JSON NOT NULL,
    `taxName` TEXT NOT NULL DEFAULT 'GST',
    `taxRateBps` INTEGER NOT NULL DEFAULT 800,
    `taxEnabled` BOOLEAN NOT NULL DEFAULT true,
    `pricesIncludeTax` BOOLEAN NOT NULL DEFAULT false,
    `taxRegistrationNo` TEXT NULL,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `Business_slug_key`(`slug`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Setting` (
    `id` CHAR(36) NOT NULL,
    `businessId` CHAR(36) NOT NULL,
    `key` VARCHAR(191) NOT NULL,
    `value` JSON NOT NULL,
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `Setting_businessId_key_key`(`businessId`, `key`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `User` (
    `id` CHAR(36) NOT NULL,
    `businessId` CHAR(36) NOT NULL,
    `kind` ENUM('STAFF', 'CUSTOMER') NOT NULL,
    `status` ENUM('ACTIVE', 'DISABLED') NOT NULL DEFAULT 'ACTIVE',
    `name` TEXT NOT NULL,
    `email` VARCHAR(191) NOT NULL,
    `mobile` VARCHAR(191) NULL,
    `passwordHash` TEXT NOT NULL,
    `emailVerifiedAt` DATETIME(3) NULL,
    `lastLoginAt` DATETIME(3) NULL,
    `failedLogins` INTEGER NOT NULL DEFAULT 0,
    `lockedUntil` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `User_businessId_kind_idx`(`businessId`, `kind`),
    UNIQUE INDEX `User_businessId_email_key`(`businessId`, `email`),
    UNIQUE INDEX `User_businessId_mobile_key`(`businessId`, `mobile`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Role` (
    `id` CHAR(36) NOT NULL,
    `businessId` CHAR(36) NOT NULL,
    `key` VARCHAR(191) NOT NULL,
    `name` TEXT NOT NULL,
    `isSystem` BOOLEAN NOT NULL DEFAULT false,
    `isStaff` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `Role_businessId_key_key`(`businessId`, `key`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Permission` (
    `key` VARCHAR(191) NOT NULL,
    `description` TEXT NOT NULL,

    PRIMARY KEY (`key`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `RolePermission` (
    `roleId` CHAR(36) NOT NULL,
    `permissionKey` VARCHAR(191) NOT NULL,

    PRIMARY KEY (`roleId`, `permissionKey`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `UserRole` (
    `userId` CHAR(36) NOT NULL,
    `roleId` CHAR(36) NOT NULL,

    PRIMARY KEY (`userId`, `roleId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `RefreshToken` (
    `id` CHAR(36) NOT NULL,
    `userId` CHAR(36) NOT NULL,
    `familyId` CHAR(36) NOT NULL,
    `tokenHash` VARCHAR(191) NOT NULL,
    `expiresAt` DATETIME(3) NOT NULL,
    `revokedAt` DATETIME(3) NULL,
    `replacedAt` DATETIME(3) NULL,
    `userAgent` TEXT NULL,
    `ip` TEXT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `RefreshToken_tokenHash_key`(`tokenHash`),
    INDEX `RefreshToken_userId_idx`(`userId`),
    INDEX `RefreshToken_familyId_idx`(`familyId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `PasswordResetToken` (
    `id` CHAR(36) NOT NULL,
    `userId` CHAR(36) NOT NULL,
    `tokenHash` VARCHAR(191) NOT NULL,
    `expiresAt` DATETIME(3) NOT NULL,
    `usedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `PasswordResetToken_tokenHash_key`(`tokenHash`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `NumberSequence` (
    `businessId` CHAR(36) NOT NULL,
    `key` VARCHAR(191) NOT NULL,
    `year` INTEGER NOT NULL,
    `value` INTEGER NOT NULL DEFAULT 0,

    PRIMARY KEY (`businessId`, `key`, `year`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Location` (
    `id` CHAR(36) NOT NULL,
    `businessId` CHAR(36) NOT NULL,
    `name` VARCHAR(191) NOT NULL,
    `atoll` TEXT NULL,
    `travelBufferMinutes` INTEGER NOT NULL DEFAULT 30,
    `onSiteAvailable` BOOLEAN NOT NULL DEFAULT true,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `sortOrder` INTEGER NOT NULL DEFAULT 0,

    UNIQUE INDEX `Location_businessId_name_key`(`businessId`, `name`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Customer` (
    `id` CHAR(36) NOT NULL,
    `businessId` CHAR(36) NOT NULL,
    `code` VARCHAR(191) NOT NULL,
    `userId` CHAR(36) NULL,
    `name` VARCHAR(191) NOT NULL,
    `mobile` VARCHAR(191) NOT NULL,
    `email` VARCHAR(191) NULL,
    `address` TEXT NOT NULL DEFAULT '',
    `island` TEXT NOT NULL DEFAULT '',
    `customerType` ENUM('INDIVIDUAL', 'COMPANY') NOT NULL DEFAULT 'INDIVIDUAL',
    `companyName` TEXT NULL,
    `notes` TEXT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `Customer_userId_key`(`userId`),
    INDEX `Customer_businessId_name_idx`(`businessId`, `name`),
    UNIQUE INDEX `Customer_businessId_code_key`(`businessId`, `code`),
    UNIQUE INDEX `Customer_businessId_mobile_key`(`businessId`, `mobile`),
    UNIQUE INDEX `Customer_businessId_email_key`(`businessId`, `email`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `EquipmentCategory` (
    `id` CHAR(36) NOT NULL,
    `businessId` CHAR(36) NOT NULL,
    `name` TEXT NOT NULL,
    `slug` VARCHAR(191) NOT NULL,
    `icon` TEXT NOT NULL DEFAULT 'wrench',
    `description` TEXT NULL,
    `fieldDefinitions` JSON NOT NULL,
    `meterType` TEXT NOT NULL DEFAULT 'NONE',
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `sortOrder` INTEGER NOT NULL DEFAULT 0,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `EquipmentCategory_businessId_slug_key`(`businessId`, `slug`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `EquipmentType` (
    `id` CHAR(36) NOT NULL,
    `businessId` CHAR(36) NOT NULL,
    `categoryId` CHAR(36) NOT NULL,
    `name` VARCHAR(191) NOT NULL,
    `isActive` BOOLEAN NOT NULL DEFAULT true,

    UNIQUE INDEX `EquipmentType_categoryId_name_key`(`categoryId`, `name`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Equipment` (
    `id` CHAR(36) NOT NULL,
    `businessId` CHAR(36) NOT NULL,
    `code` VARCHAR(191) NOT NULL,
    `customerId` CHAR(36) NOT NULL,
    `categoryId` CHAR(36) NOT NULL,
    `typeId` CHAR(36) NULL,
    `name` TEXT NULL,
    `brand` TEXT NOT NULL DEFAULT '',
    `model` TEXT NOT NULL DEFAULT '',
    `serialNumber` VARCHAR(191) NOT NULL DEFAULT '',
    `purchaseDate` DATE NULL,
    `installationDate` DATE NULL,
    `warrantyExpiry` DATE NULL,
    `location` TEXT NOT NULL DEFAULT '',
    `remarks` TEXT NOT NULL DEFAULT '',
    `customFields` JSON NOT NULL,
    `meterReading` INTEGER NULL,
    `qrToken` VARCHAR(191) NOT NULL,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `Equipment_qrToken_key`(`qrToken`),
    INDEX `Equipment_businessId_customerId_idx`(`businessId`, `customerId`),
    INDEX `Equipment_businessId_serialNumber_idx`(`businessId`, `serialNumber`),
    UNIQUE INDEX `Equipment_businessId_code_key`(`businessId`, `code`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Attachment` (
    `id` CHAR(36) NOT NULL,
    `businessId` CHAR(36) NOT NULL,
    `kind` ENUM('PHOTO', 'VIDEO', 'DOCUMENT') NOT NULL,
    `storageKey` VARCHAR(191) NOT NULL,
    `fileName` TEXT NOT NULL,
    `mimeType` TEXT NOT NULL,
    `size` INTEGER NOT NULL,
    `context` TEXT NULL,
    `uploadedById` CHAR(36) NOT NULL,
    `equipmentId` CHAR(36) NULL,
    `serviceRequestId` CHAR(36) NULL,
    `jobCardId` CHAR(36) NULL,
    `inspectionId` CHAR(36) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `Attachment_storageKey_key`(`storageKey`),
    INDEX `Attachment_businessId_uploadedById_idx`(`businessId`, `uploadedById`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ServiceCategory` (
    `id` CHAR(36) NOT NULL,
    `businessId` CHAR(36) NOT NULL,
    `equipmentCategoryId` CHAR(36) NULL,
    `name` TEXT NOT NULL,
    `slug` VARCHAR(191) NOT NULL,
    `description` TEXT NOT NULL DEFAULT '',
    `icon` TEXT NOT NULL DEFAULT 'wrench',
    `imageUrl` TEXT NULL,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `sortOrder` INTEGER NOT NULL DEFAULT 0,

    UNIQUE INDEX `ServiceCategory_businessId_slug_key`(`businessId`, `slug`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Skill` (
    `id` CHAR(36) NOT NULL,
    `businessId` CHAR(36) NOT NULL,
    `name` VARCHAR(191) NOT NULL,

    UNIQUE INDEX `Skill_businessId_name_key`(`businessId`, `name`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Service` (
    `id` CHAR(36) NOT NULL,
    `businessId` CHAR(36) NOT NULL,
    `categoryId` CHAR(36) NOT NULL,
    `name` TEXT NOT NULL,
    `slug` VARCHAR(191) NOT NULL,
    `description` TEXT NOT NULL DEFAULT '',
    `durationMinutes` INTEGER NOT NULL DEFAULT 60,
    `priceType` ENUM('FIXED', 'FROM', 'ON_INSPECTION') NOT NULL DEFAULT 'ON_INSPECTION',
    `price` INTEGER NULL,
    `bookingMethod` ENUM('AUTOMATIC', 'CONFIRMATION_REQUIRED', 'REQUEST_ONLY', 'EMERGENCY') NOT NULL DEFAULT 'CONFIRMATION_REQUIRED',
    `bookingSuspended` BOOLEAN NOT NULL DEFAULT false,
    `suspendedReason` TEXT NULL,
    `serviceMethods` JSON NOT NULL,
    `warrantyDays` INTEGER NULL,
    `isPublished` BOOLEAN NOT NULL DEFAULT true,
    `sortOrder` INTEGER NOT NULL DEFAULT 0,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `Service_businessId_slug_key`(`businessId`, `slug`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ServiceSkill` (
    `serviceId` CHAR(36) NOT NULL,
    `skillId` CHAR(36) NOT NULL,

    PRIMARY KEY (`serviceId`, `skillId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `WorkingHours` (
    `id` CHAR(36) NOT NULL,
    `businessId` CHAR(36) NOT NULL,
    `weekday` INTEGER NOT NULL,
    `opensAt` TEXT NOT NULL DEFAULT '08:00',
    `closesAt` TEXT NOT NULL DEFAULT '17:00',
    `isClosed` BOOLEAN NOT NULL DEFAULT false,

    UNIQUE INDEX `WorkingHours_businessId_weekday_key`(`businessId`, `weekday`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Holiday` (
    `id` CHAR(36) NOT NULL,
    `businessId` CHAR(36) NOT NULL,
    `date` DATE NOT NULL,
    `name` TEXT NOT NULL,

    UNIQUE INDEX `Holiday_businessId_date_key`(`businessId`, `date`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Technician` (
    `id` CHAR(36) NOT NULL,
    `businessId` CHAR(36) NOT NULL,
    `userId` CHAR(36) NOT NULL,
    `code` VARCHAR(191) NOT NULL,
    `displayName` TEXT NOT NULL,
    `phone` TEXT NULL,
    `maxJobsPerDay` INTEGER NOT NULL DEFAULT 8,
    `doesOnSite` BOOLEAN NOT NULL DEFAULT true,
    `color` TEXT NOT NULL DEFAULT '#2563eb',
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `Technician_userId_key`(`userId`),
    UNIQUE INDEX `Technician_businessId_code_key`(`businessId`, `code`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `TechnicianSkill` (
    `technicianId` CHAR(36) NOT NULL,
    `skillId` CHAR(36) NOT NULL,

    PRIMARY KEY (`technicianId`, `skillId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `TechnicianAvailability` (
    `id` CHAR(36) NOT NULL,
    `businessId` CHAR(36) NOT NULL,
    `technicianId` CHAR(36) NOT NULL,
    `startsAt` DATETIME(3) NOT NULL,
    `endsAt` DATETIME(3) NOT NULL,
    `reason` TEXT NOT NULL DEFAULT 'Unavailable',

    INDEX `TechnicianAvailability_technicianId_startsAt_idx`(`technicianId`, `startsAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ServiceRequest` (
    `id` CHAR(36) NOT NULL,
    `businessId` CHAR(36) NOT NULL,
    `number` VARCHAR(191) NOT NULL,
    `customerId` CHAR(36) NOT NULL,
    `equipmentId` CHAR(36) NOT NULL,
    `serviceId` CHAR(36) NOT NULL,
    `problemDescription` TEXT NOT NULL,
    `preferredDate` DATE NULL,
    `preferredTime` TEXT NULL,
    `serviceMethod` ENUM('WORKSHOP', 'ON_SITE', 'PICKUP_DELIVERY') NOT NULL,
    `serviceLocation` TEXT NOT NULL DEFAULT '',
    `comments` TEXT NOT NULL DEFAULT '',
    `bookingMethod` ENUM('AUTOMATIC', 'CONFIRMATION_REQUIRED', 'REQUEST_ONLY', 'EMERGENCY') NOT NULL,
    `priority` ENUM('LOW', 'NORMAL', 'HIGH', 'EMERGENCY') NOT NULL DEFAULT 'NORMAL',
    `status` ENUM('NEW', 'UNDER_REVIEW', 'ACCEPTED', 'REJECTED', 'APPOINTMENT_PROPOSED', 'APPOINTMENT_CONFIRMED', 'CONVERTED', 'CANCELLED') NOT NULL DEFAULT 'NEW',
    `source` ENUM('PORTAL', 'PHONE', 'WALK_IN', 'WHATSAPP', 'EMAIL') NOT NULL DEFAULT 'PORTAL',
    `assignedToId` CHAR(36) NULL,
    `warrantyFlag` BOOLEAN NOT NULL DEFAULT false,
    `rejectionReason` TEXT NULL,
    `createdById` CHAR(36) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `ServiceRequest_businessId_status_idx`(`businessId`, `status`),
    INDEX `ServiceRequest_businessId_customerId_idx`(`businessId`, `customerId`),
    INDEX `ServiceRequest_businessId_createdAt_idx`(`businessId`, `createdAt`),
    UNIQUE INDEX `ServiceRequest_businessId_number_key`(`businessId`, `number`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Appointment` (
    `id` CHAR(36) NOT NULL,
    `businessId` CHAR(36) NOT NULL,
    `number` VARCHAR(191) NOT NULL,
    `serviceRequestId` CHAR(36) NOT NULL,
    `customerId` CHAR(36) NOT NULL,
    `technicianId` CHAR(36) NULL,
    `startsAt` DATETIME(3) NOT NULL,
    `endsAt` DATETIME(3) NOT NULL,
    `blockStart` DATETIME(3) NOT NULL,
    `blockEnd` DATETIME(3) NOT NULL,
    `serviceMethod` ENUM('WORKSHOP', 'ON_SITE', 'PICKUP_DELIVERY') NOT NULL,
    `status` ENUM('PROPOSED', 'CONFIRMED', 'DECLINED', 'RESCHEDULED', 'CHECKED_IN', 'COMPLETED', 'NO_SHOW', 'CANCELLED') NOT NULL DEFAULT 'PROPOSED',
    `notes` TEXT NOT NULL DEFAULT '',
    `createdById` CHAR(36) NOT NULL,
    `customerResponseAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `Appointment_businessId_startsAt_idx`(`businessId`, `startsAt`),
    INDEX `Appointment_technicianId_startsAt_idx`(`technicianId`, `startsAt`),
    UNIQUE INDEX `Appointment_businessId_number_key`(`businessId`, `number`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `JobCard` (
    `id` CHAR(36) NOT NULL,
    `businessId` CHAR(36) NOT NULL,
    `number` VARCHAR(191) NOT NULL,
    `serviceRequestId` CHAR(36) NULL,
    `customerId` CHAR(36) NOT NULL,
    `equipmentId` CHAR(36) NOT NULL,
    `serviceId` CHAR(36) NOT NULL,
    `status` ENUM('EQUIPMENT_RECEIVED', 'AWAITING_INSPECTION', 'INSPECTION_IN_PROGRESS', 'AWAITING_QUOTATION', 'AWAITING_CUSTOMER_APPROVAL', 'AWAITING_SPARE_PARTS', 'REPAIR_IN_PROGRESS', 'TESTING', 'QUALITY_CHECK', 'READY_FOR_COLLECTION', 'DELIVERED', 'CLOSED', 'CANCELLED') NOT NULL DEFAULT 'EQUIPMENT_RECEIVED',
    `priority` ENUM('LOW', 'NORMAL', 'HIGH', 'EMERGENCY') NOT NULL DEFAULT 'NORMAL',
    `serviceMethod` ENUM('WORKSHOP', 'ON_SITE', 'PICKUP_DELIVERY') NOT NULL DEFAULT 'WORKSHOP',
    `serviceLocation` TEXT NOT NULL DEFAULT '',
    `receivedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `expectedCompletionAt` DATETIME(3) NULL,
    `receivingCondition` TEXT NOT NULL DEFAULT '',
    `visibleDamage` TEXT NOT NULL DEFAULT '',
    `accessoriesReceived` TEXT NOT NULL DEFAULT '',
    `customerComplaint` TEXT NOT NULL DEFAULT '',
    `customerRemarks` TEXT NOT NULL DEFAULT '',
    `meterReadingIn` INTEGER NULL,
    `identifiedFaults` TEXT NOT NULL DEFAULT '',
    `probableCause` TEXT NOT NULL DEFAULT '',
    `recommendedRepair` TEXT NOT NULL DEFAULT '',
    `requiredParts` TEXT NOT NULL DEFAULT '',
    `estimatedLabourMinutes` INTEGER NULL,
    `workPerformed` TEXT NOT NULL DEFAULT '',
    `technicianRemarks` TEXT NOT NULL DEFAULT '',
    `workStartedAt` DATETIME(3) NULL,
    `workCompletedAt` DATETIME(3) NULL,
    `testingProcedure` TEXT NOT NULL DEFAULT '',
    `testResults` TEXT NOT NULL DEFAULT '',
    `qualityApprovedById` CHAR(36) NULL,
    `qualityApprovedAt` DATETIME(3) NULL,
    `qualityRemarks` TEXT NOT NULL DEFAULT '',
    `completionRemarks` TEXT NOT NULL DEFAULT '',
    `handoverTo` TEXT NOT NULL DEFAULT '',
    `handoverAt` DATETIME(3) NULL,
    `customerConfirmedAt` DATETIME(3) NULL,
    `isWarrantyJob` BOOLEAN NOT NULL DEFAULT false,
    `createdById` CHAR(36) NOT NULL,
    `closedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `JobCard_serviceRequestId_key`(`serviceRequestId`),
    INDEX `JobCard_businessId_status_idx`(`businessId`, `status`),
    INDEX `JobCard_businessId_equipmentId_idx`(`businessId`, `equipmentId`),
    INDEX `JobCard_businessId_customerId_idx`(`businessId`, `customerId`),
    UNIQUE INDEX `JobCard_businessId_number_key`(`businessId`, `number`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `JobAssignment` (
    `id` CHAR(36) NOT NULL,
    `jobCardId` CHAR(36) NOT NULL,
    `technicianId` CHAR(36) NOT NULL,
    `isLead` BOOLEAN NOT NULL DEFAULT false,
    `assignedById` CHAR(36) NOT NULL,
    `assignedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `acceptedAt` DATETIME(3) NULL,
    `removedAt` DATETIME(3) NULL,

    INDEX `JobAssignment_technicianId_removedAt_idx`(`technicianId`, `removedAt`),
    INDEX `JobAssignment_jobCardId_idx`(`jobCardId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `InspectionTemplate` (
    `id` CHAR(36) NOT NULL,
    `businessId` CHAR(36) NOT NULL,
    `equipmentCategoryId` CHAR(36) NOT NULL,
    `name` TEXT NOT NULL,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `InspectionTemplateItem` (
    `id` CHAR(36) NOT NULL,
    `templateId` CHAR(36) NOT NULL,
    `section` TEXT NOT NULL DEFAULT 'General',
    `label` TEXT NOT NULL,
    `responseType` ENUM('PASS_FAIL', 'NORMAL_ABNORMAL', 'NUMBER', 'TEXT', 'PHOTO') NOT NULL,
    `unit` TEXT NULL,
    `required` BOOLEAN NOT NULL DEFAULT false,
    `sortOrder` INTEGER NOT NULL DEFAULT 0,
    `isActive` BOOLEAN NOT NULL DEFAULT true,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Inspection` (
    `id` CHAR(36) NOT NULL,
    `businessId` CHAR(36) NOT NULL,
    `jobCardId` CHAR(36) NOT NULL,
    `templateId` CHAR(36) NULL,
    `technicianId` CHAR(36) NULL,
    `summary` TEXT NOT NULL DEFAULT '',
    `remarks` TEXT NOT NULL DEFAULT '',
    `startedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `completedAt` DATETIME(3) NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `InspectionResult` (
    `id` CHAR(36) NOT NULL,
    `inspectionId` CHAR(36) NOT NULL,
    `templateItemId` CHAR(36) NULL,
    `section` TEXT NOT NULL,
    `label` TEXT NOT NULL,
    `responseType` ENUM('PASS_FAIL', 'NORMAL_ABNORMAL', 'NUMBER', 'TEXT', 'PHOTO') NOT NULL,
    `value` TEXT NULL,
    `numericValue` DOUBLE NULL,
    `unit` TEXT NULL,
    `comment` TEXT NOT NULL DEFAULT '',

    UNIQUE INDEX `InspectionResult_inspectionId_templateItemId_key`(`inspectionId`, `templateItemId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `JobActivity` (
    `id` CHAR(36) NOT NULL,
    `businessId` CHAR(36) NOT NULL,
    `jobCardId` CHAR(36) NOT NULL,
    `userId` CHAR(36) NULL,
    `type` TEXT NOT NULL,
    `message` TEXT NOT NULL,
    `data` JSON NULL,
    `isPublic` BOOLEAN NOT NULL DEFAULT false,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `JobActivity_jobCardId_createdAt_idx`(`jobCardId`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `StatusHistory` (
    `id` CHAR(36) NOT NULL,
    `businessId` CHAR(36) NOT NULL,
    `entityType` VARCHAR(191) NOT NULL,
    `entityId` CHAR(36) NOT NULL,
    `fromStatus` TEXT NULL,
    `toStatus` TEXT NOT NULL,
    `changedById` CHAR(36) NULL,
    `note` TEXT NOT NULL DEFAULT '',
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `StatusHistory_entityType_entityId_createdAt_idx`(`entityType`, `entityId`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Quotation` (
    `id` CHAR(36) NOT NULL,
    `businessId` CHAR(36) NOT NULL,
    `number` VARCHAR(191) NOT NULL,
    `version` INTEGER NOT NULL DEFAULT 1,
    `previousVersionId` CHAR(36) NULL,
    `jobCardId` CHAR(36) NOT NULL,
    `customerId` CHAR(36) NOT NULL,
    `equipmentId` CHAR(36) NOT NULL,
    `status` ENUM('DRAFT', 'SENT', 'APPROVED', 'REJECTED', 'CLARIFICATION_REQUESTED', 'SUPERSEDED', 'EXPIRED') NOT NULL DEFAULT 'DRAFT',
    `findings` TEXT NOT NULL DEFAULT '',
    `recommendedRepairs` TEXT NOT NULL DEFAULT '',
    `notes` TEXT NOT NULL DEFAULT '',
    `currency` TEXT NOT NULL DEFAULT 'MVR',
    `subtotal` INTEGER NOT NULL DEFAULT 0,
    `labourTotal` INTEGER NOT NULL DEFAULT 0,
    `partsTotal` INTEGER NOT NULL DEFAULT 0,
    `otherTotal` INTEGER NOT NULL DEFAULT 0,
    `discount` INTEGER NOT NULL DEFAULT 0,
    `discountTotal` INTEGER NOT NULL DEFAULT 0,
    `taxName` TEXT NOT NULL DEFAULT 'GST',
    `taxRateBps` INTEGER NOT NULL DEFAULT 0,
    `pricesIncludeTax` BOOLEAN NOT NULL DEFAULT false,
    `taxTotal` INTEGER NOT NULL DEFAULT 0,
    `total` INTEGER NOT NULL DEFAULT 0,
    `validUntil` DATE NULL,
    `estimatedCompletionDate` DATE NULL,
    `sentAt` DATETIME(3) NULL,
    `respondedAt` DATETIME(3) NULL,
    `respondedById` CHAR(36) NULL,
    `customerRemarks` TEXT NOT NULL DEFAULT '',
    `createdById` CHAR(36) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `Quotation_previousVersionId_key`(`previousVersionId`),
    INDEX `Quotation_businessId_status_idx`(`businessId`, `status`),
    INDEX `Quotation_jobCardId_idx`(`jobCardId`),
    UNIQUE INDEX `Quotation_businessId_number_version_key`(`businessId`, `number`, `version`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `QuotationItem` (
    `id` CHAR(36) NOT NULL,
    `quotationId` CHAR(36) NOT NULL,
    `kind` ENUM('LABOUR', 'PART', 'CONSUMABLE', 'TRANSPORT', 'OTHER') NOT NULL,
    `inventoryItemId` CHAR(36) NULL,
    `description` TEXT NOT NULL,
    `quantity` DECIMAL(12, 3) NOT NULL,
    `unitPrice` INTEGER NOT NULL,
    `discount` INTEGER NOT NULL DEFAULT 0,
    `taxable` BOOLEAN NOT NULL DEFAULT true,
    `lineTotal` INTEGER NOT NULL,
    `sortOrder` INTEGER NOT NULL DEFAULT 0,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Supplier` (
    `id` CHAR(36) NOT NULL,
    `businessId` CHAR(36) NOT NULL,
    `name` VARCHAR(191) NOT NULL,
    `contact` TEXT NOT NULL DEFAULT '',
    `phone` TEXT NOT NULL DEFAULT '',
    `email` TEXT NOT NULL DEFAULT '',
    `address` TEXT NOT NULL DEFAULT '',
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `Supplier_businessId_name_key`(`businessId`, `name`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `InventoryItem` (
    `id` CHAR(36) NOT NULL,
    `businessId` CHAR(36) NOT NULL,
    `sku` VARCHAR(191) NOT NULL,
    `description` VARCHAR(191) NOT NULL,
    `category` TEXT NOT NULL DEFAULT 'Spare part',
    `brand` TEXT NOT NULL DEFAULT '',
    `compatibleEquipment` TEXT NOT NULL DEFAULT '',
    `supplierId` CHAR(36) NULL,
    `unit` TEXT NOT NULL DEFAULT 'pcs',
    `purchasePrice` INTEGER NOT NULL DEFAULT 0,
    `sellingPrice` INTEGER NOT NULL DEFAULT 0,
    `currentStock` DECIMAL(12, 3) NOT NULL DEFAULT 0,
    `minimumStock` DECIMAL(12, 3) NOT NULL DEFAULT 0,
    `storageLocation` TEXT NOT NULL DEFAULT '',
    `isConsumable` BOOLEAN NOT NULL DEFAULT false,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `InventoryItem_businessId_description_idx`(`businessId`, `description`),
    UNIQUE INDEX `InventoryItem_businessId_sku_key`(`businessId`, `sku`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Purchase` (
    `id` CHAR(36) NOT NULL,
    `businessId` CHAR(36) NOT NULL,
    `number` VARCHAR(191) NOT NULL,
    `supplierId` CHAR(36) NOT NULL,
    `status` ENUM('ORDERED', 'PARTIALLY_RECEIVED', 'RECEIVED', 'CANCELLED') NOT NULL DEFAULT 'ORDERED',
    `supplierRef` TEXT NOT NULL DEFAULT '',
    `orderedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `receivedAt` DATETIME(3) NULL,
    `total` INTEGER NOT NULL DEFAULT 0,
    `notes` TEXT NOT NULL DEFAULT '',
    `createdById` CHAR(36) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `Purchase_businessId_number_key`(`businessId`, `number`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `PurchaseItem` (
    `id` CHAR(36) NOT NULL,
    `purchaseId` CHAR(36) NOT NULL,
    `inventoryItemId` CHAR(36) NOT NULL,
    `quantity` DECIMAL(12, 3) NOT NULL,
    `receivedQuantity` DECIMAL(12, 3) NOT NULL DEFAULT 0,
    `unitCost` INTEGER NOT NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `StockTransaction` (
    `id` CHAR(36) NOT NULL,
    `businessId` CHAR(36) NOT NULL,
    `inventoryItemId` CHAR(36) NOT NULL,
    `type` ENUM('OPENING', 'PURCHASE_RECEIPT', 'ISSUE_TO_JOB', 'RETURN_FROM_JOB', 'RETURN_TO_SUPPLIER', 'DAMAGED', 'ADJUSTMENT') NOT NULL,
    `quantity` DECIMAL(12, 3) NOT NULL,
    `unitCost` INTEGER NOT NULL DEFAULT 0,
    `balanceAfter` DECIMAL(12, 3) NOT NULL,
    `jobCardId` CHAR(36) NULL,
    `purchaseId` CHAR(36) NULL,
    `reference` TEXT NOT NULL DEFAULT '',
    `reason` TEXT NOT NULL DEFAULT '',
    `createdById` CHAR(36) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `StockTransaction_businessId_inventoryItemId_createdAt_idx`(`businessId`, `inventoryItemId`, `createdAt`),
    INDEX `StockTransaction_jobCardId_idx`(`jobCardId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `JobPart` (
    `id` CHAR(36) NOT NULL,
    `businessId` CHAR(36) NOT NULL,
    `jobCardId` CHAR(36) NOT NULL,
    `inventoryItemId` CHAR(36) NULL,
    `description` TEXT NOT NULL,
    `quantity` DECIMAL(12, 3) NOT NULL,
    `unitPrice` INTEGER NOT NULL,
    `chargeable` BOOLEAN NOT NULL DEFAULT true,
    `quotationItemId` CHAR(36) NULL,
    `stockTransactionId` CHAR(36) NULL,
    `recordedById` CHAR(36) NOT NULL,
    `returnedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `JobPart_stockTransactionId_key`(`stockTransactionId`),
    INDEX `JobPart_jobCardId_idx`(`jobCardId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Invoice` (
    `id` CHAR(36) NOT NULL,
    `businessId` CHAR(36) NOT NULL,
    `number` VARCHAR(191) NULL,
    `jobCardId` CHAR(36) NULL,
    `quotationId` CHAR(36) NULL,
    `customerId` CHAR(36) NOT NULL,
    `equipmentId` CHAR(36) NULL,
    `status` ENUM('DRAFT', 'ISSUED', 'VOID') NOT NULL DEFAULT 'DRAFT',
    `paymentStatus` ENUM('UNPAID', 'PARTIALLY_PAID', 'PAID', 'REFUNDED', 'CANCELLED') NOT NULL DEFAULT 'UNPAID',
    `currency` TEXT NOT NULL DEFAULT 'MVR',
    `subtotal` INTEGER NOT NULL DEFAULT 0,
    `labourTotal` INTEGER NOT NULL DEFAULT 0,
    `partsTotal` INTEGER NOT NULL DEFAULT 0,
    `otherTotal` INTEGER NOT NULL DEFAULT 0,
    `discount` INTEGER NOT NULL DEFAULT 0,
    `discountTotal` INTEGER NOT NULL DEFAULT 0,
    `taxName` TEXT NOT NULL DEFAULT 'GST',
    `taxRateBps` INTEGER NOT NULL DEFAULT 0,
    `pricesIncludeTax` BOOLEAN NOT NULL DEFAULT false,
    `taxTotal` INTEGER NOT NULL DEFAULT 0,
    `total` INTEGER NOT NULL DEFAULT 0,
    `amountPaid` INTEGER NOT NULL DEFAULT 0,
    `amountRefunded` INTEGER NOT NULL DEFAULT 0,
    `balance` INTEGER NOT NULL DEFAULT 0,
    `notes` TEXT NOT NULL DEFAULT '',
    `issuedAt` DATETIME(3) NULL,
    `dueAt` DATE NULL,
    `voidedAt` DATETIME(3) NULL,
    `voidedById` CHAR(36) NULL,
    `voidReason` TEXT NULL,
    `createdById` CHAR(36) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `Invoice_businessId_paymentStatus_idx`(`businessId`, `paymentStatus`),
    INDEX `Invoice_businessId_customerId_idx`(`businessId`, `customerId`),
    INDEX `Invoice_businessId_issuedAt_idx`(`businessId`, `issuedAt`),
    UNIQUE INDEX `Invoice_businessId_number_key`(`businessId`, `number`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `InvoiceItem` (
    `id` CHAR(36) NOT NULL,
    `invoiceId` CHAR(36) NOT NULL,
    `kind` ENUM('LABOUR', 'PART', 'CONSUMABLE', 'TRANSPORT', 'OTHER') NOT NULL,
    `inventoryItemId` CHAR(36) NULL,
    `description` TEXT NOT NULL,
    `quantity` DECIMAL(12, 3) NOT NULL,
    `unitPrice` INTEGER NOT NULL,
    `discount` INTEGER NOT NULL DEFAULT 0,
    `taxable` BOOLEAN NOT NULL DEFAULT true,
    `lineTotal` INTEGER NOT NULL,
    `sortOrder` INTEGER NOT NULL DEFAULT 0,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `PaymentMethod` (
    `id` CHAR(36) NOT NULL,
    `businessId` CHAR(36) NOT NULL,
    `code` VARCHAR(191) NOT NULL,
    `name` TEXT NOT NULL,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `sortOrder` INTEGER NOT NULL DEFAULT 0,

    UNIQUE INDEX `PaymentMethod_businessId_code_key`(`businessId`, `code`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Payment` (
    `id` CHAR(36) NOT NULL,
    `businessId` CHAR(36) NOT NULL,
    `receiptNumber` VARCHAR(191) NOT NULL,
    `invoiceId` CHAR(36) NOT NULL,
    `amount` INTEGER NOT NULL,
    `currency` TEXT NOT NULL DEFAULT 'MVR',
    `method` TEXT NOT NULL,
    `reference` TEXT NOT NULL DEFAULT '',
    `isAdvance` BOOLEAN NOT NULL DEFAULT false,
    `status` ENUM('VALID', 'REVERSED') NOT NULL DEFAULT 'VALID',
    `receivedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `receivedById` CHAR(36) NOT NULL,
    `reversedAt` DATETIME(3) NULL,
    `reversedById` CHAR(36) NULL,
    `reversalReason` TEXT NULL,
    `notes` TEXT NOT NULL DEFAULT '',
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `Payment_businessId_receivedAt_idx`(`businessId`, `receivedAt`),
    INDEX `Payment_invoiceId_idx`(`invoiceId`),
    UNIQUE INDEX `Payment_businessId_receiptNumber_key`(`businessId`, `receiptNumber`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Refund` (
    `id` CHAR(36) NOT NULL,
    `businessId` CHAR(36) NOT NULL,
    `invoiceId` CHAR(36) NOT NULL,
    `paymentId` CHAR(36) NULL,
    `amount` INTEGER NOT NULL,
    `method` TEXT NOT NULL,
    `reference` TEXT NOT NULL DEFAULT '',
    `reason` TEXT NOT NULL,
    `refundedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `createdById` CHAR(36) NOT NULL,

    INDEX `Refund_invoiceId_idx`(`invoiceId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Warranty` (
    `id` CHAR(36) NOT NULL,
    `businessId` CHAR(36) NOT NULL,
    `jobCardId` CHAR(36) NOT NULL,
    `customerId` CHAR(36) NOT NULL,
    `equipmentId` CHAR(36) NOT NULL,
    `type` ENUM('LABOUR', 'PART', 'PACKAGE') NOT NULL,
    `startsOn` DATE NOT NULL,
    `endsOn` DATE NOT NULL,
    `coveredComponents` TEXT NOT NULL,
    `conditions` TEXT NOT NULL DEFAULT '',
    `status` ENUM('ACTIVE', 'EXPIRED', 'VOID') NOT NULL DEFAULT 'ACTIVE',
    `expiryNotifiedAt` DATETIME(3) NULL,
    `createdById` CHAR(36) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `Warranty_businessId_equipmentId_endsOn_idx`(`businessId`, `equipmentId`, `endsOn`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `WarrantyClaim` (
    `id` CHAR(36) NOT NULL,
    `businessId` CHAR(36) NOT NULL,
    `warrantyId` CHAR(36) NOT NULL,
    `serviceRequestId` CHAR(36) NOT NULL,
    `status` ENUM('FLAGGED', 'UNDER_REVIEW', 'APPROVED', 'REJECTED') NOT NULL DEFAULT 'FLAGGED',
    `reviewedById` CHAR(36) NULL,
    `reviewedAt` DATETIME(3) NULL,
    `decisionNotes` TEXT NOT NULL DEFAULT '',
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `WarrantyClaim_warrantyId_serviceRequestId_key`(`warrantyId`, `serviceRequestId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `MaintenancePlan` (
    `id` CHAR(36) NOT NULL,
    `businessId` CHAR(36) NOT NULL,
    `name` TEXT NOT NULL,
    `equipmentCategoryId` CHAR(36) NULL,
    `serviceId` CHAR(36) NOT NULL,
    `intervalType` ENUM('DAYS', 'MONTHS', 'MILEAGE_KM', 'RUNNING_HOURS') NOT NULL,
    `intervalValue` INTEGER NOT NULL,
    `reminderLeadDays` INTEGER NOT NULL DEFAULT 7,
    `autoApply` BOOLEAN NOT NULL DEFAULT true,
    `isActive` BOOLEAN NOT NULL DEFAULT true,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `MaintenanceSchedule` (
    `id` CHAR(36) NOT NULL,
    `businessId` CHAR(36) NOT NULL,
    `equipmentId` CHAR(36) NOT NULL,
    `planId` CHAR(36) NULL,
    `serviceId` CHAR(36) NOT NULL,
    `intervalType` ENUM('DAYS', 'MONTHS', 'MILEAGE_KM', 'RUNNING_HOURS') NOT NULL,
    `intervalValue` INTEGER NOT NULL,
    `reminderLeadDays` INTEGER NOT NULL DEFAULT 7,
    `lastServiceOn` DATE NULL,
    `lastMeter` INTEGER NULL,
    `nextDueOn` DATE NULL,
    `nextDueMeter` INTEGER NULL,
    `status` ENUM('ACTIVE', 'PAUSED', 'ENDED') NOT NULL DEFAULT 'ACTIVE',
    `lastRemindedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `MaintenanceSchedule_businessId_status_nextDueOn_idx`(`businessId`, `status`, `nextDueOn`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `NotificationTemplate` (
    `id` CHAR(36) NOT NULL,
    `businessId` CHAR(36) NOT NULL,
    `event` VARCHAR(191) NOT NULL,
    `channel` ENUM('IN_APP', 'EMAIL', 'WHATSAPP', 'SMS', 'PUSH') NOT NULL,
    `subject` TEXT NOT NULL DEFAULT '',
    `body` TEXT NOT NULL,
    `providerTemplate` TEXT NULL,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `NotificationTemplate_businessId_event_channel_key`(`businessId`, `event`, `channel`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Notification` (
    `id` CHAR(36) NOT NULL,
    `businessId` CHAR(36) NOT NULL,
    `userId` CHAR(36) NULL,
    `customerId` CHAR(36) NULL,
    `audience` TEXT NOT NULL DEFAULT 'CUSTOMER',
    `event` TEXT NOT NULL,
    `channel` ENUM('IN_APP', 'EMAIL', 'WHATSAPP', 'SMS', 'PUSH') NOT NULL,
    `recipient` TEXT NOT NULL DEFAULT '',
    `subject` TEXT NOT NULL DEFAULT '',
    `body` TEXT NOT NULL,
    `link` TEXT NULL,
    `data` JSON NULL,
    `status` ENUM('PENDING', 'SENT', 'DELIVERED', 'READ', 'FAILED', 'SKIPPED') NOT NULL DEFAULT 'PENDING',
    `attempts` INTEGER NOT NULL DEFAULT 0,
    `lastError` TEXT NULL,
    `providerMessageId` TEXT NULL,
    `scheduledAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `sentAt` DATETIME(3) NULL,
    `deliveredAt` DATETIME(3) NULL,
    `readAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `Notification_status_channel_scheduledAt_idx`(`status`, `channel`, `scheduledAt`),
    INDEX `Notification_userId_channel_readAt_idx`(`userId`, `channel`, `readAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `CustomerFeedback` (
    `id` CHAR(36) NOT NULL,
    `businessId` CHAR(36) NOT NULL,
    `jobCardId` CHAR(36) NULL,
    `customerId` CHAR(36) NOT NULL,
    `rating` INTEGER NOT NULL,
    `comment` TEXT NOT NULL DEFAULT '',
    `isPublished` BOOLEAN NOT NULL DEFAULT false,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `CustomerFeedback_jobCardId_customerId_key`(`jobCardId`, `customerId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ContactMessage` (
    `id` CHAR(36) NOT NULL,
    `businessId` CHAR(36) NOT NULL,
    `name` TEXT NOT NULL,
    `email` TEXT NOT NULL DEFAULT '',
    `phone` TEXT NOT NULL DEFAULT '',
    `message` TEXT NOT NULL,
    `handledAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `AuditLog` (
    `id` CHAR(36) NOT NULL,
    `businessId` CHAR(36) NULL,
    `userId` CHAR(36) NULL,
    `action` TEXT NOT NULL,
    `entityType` VARCHAR(191) NOT NULL,
    `entityId` VARCHAR(191) NULL,
    `before` JSON NULL,
    `after` JSON NULL,
    `ip` TEXT NULL,
    `userAgent` TEXT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `AuditLog_businessId_entityType_entityId_idx`(`businessId`, `entityType`, `entityId`),
    INDEX `AuditLog_businessId_createdAt_idx`(`businessId`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `Setting` ADD CONSTRAINT `Setting_businessId_fkey` FOREIGN KEY (`businessId`) REFERENCES `Business`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `User` ADD CONSTRAINT `User_businessId_fkey` FOREIGN KEY (`businessId`) REFERENCES `Business`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Role` ADD CONSTRAINT `Role_businessId_fkey` FOREIGN KEY (`businessId`) REFERENCES `Business`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `RolePermission` ADD CONSTRAINT `RolePermission_roleId_fkey` FOREIGN KEY (`roleId`) REFERENCES `Role`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `RolePermission` ADD CONSTRAINT `RolePermission_permissionKey_fkey` FOREIGN KEY (`permissionKey`) REFERENCES `Permission`(`key`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `UserRole` ADD CONSTRAINT `UserRole_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `UserRole` ADD CONSTRAINT `UserRole_roleId_fkey` FOREIGN KEY (`roleId`) REFERENCES `Role`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `RefreshToken` ADD CONSTRAINT `RefreshToken_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `PasswordResetToken` ADD CONSTRAINT `PasswordResetToken_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Customer` ADD CONSTRAINT `Customer_businessId_fkey` FOREIGN KEY (`businessId`) REFERENCES `Business`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Customer` ADD CONSTRAINT `Customer_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `EquipmentType` ADD CONSTRAINT `EquipmentType_categoryId_fkey` FOREIGN KEY (`categoryId`) REFERENCES `EquipmentCategory`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Equipment` ADD CONSTRAINT `Equipment_customerId_fkey` FOREIGN KEY (`customerId`) REFERENCES `Customer`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Equipment` ADD CONSTRAINT `Equipment_categoryId_fkey` FOREIGN KEY (`categoryId`) REFERENCES `EquipmentCategory`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Equipment` ADD CONSTRAINT `Equipment_typeId_fkey` FOREIGN KEY (`typeId`) REFERENCES `EquipmentType`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Attachment` ADD CONSTRAINT `Attachment_equipmentId_fkey` FOREIGN KEY (`equipmentId`) REFERENCES `Equipment`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Attachment` ADD CONSTRAINT `Attachment_serviceRequestId_fkey` FOREIGN KEY (`serviceRequestId`) REFERENCES `ServiceRequest`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Attachment` ADD CONSTRAINT `Attachment_jobCardId_fkey` FOREIGN KEY (`jobCardId`) REFERENCES `JobCard`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Attachment` ADD CONSTRAINT `Attachment_inspectionId_fkey` FOREIGN KEY (`inspectionId`) REFERENCES `Inspection`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ServiceCategory` ADD CONSTRAINT `ServiceCategory_equipmentCategoryId_fkey` FOREIGN KEY (`equipmentCategoryId`) REFERENCES `EquipmentCategory`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Service` ADD CONSTRAINT `Service_categoryId_fkey` FOREIGN KEY (`categoryId`) REFERENCES `ServiceCategory`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ServiceSkill` ADD CONSTRAINT `ServiceSkill_serviceId_fkey` FOREIGN KEY (`serviceId`) REFERENCES `Service`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ServiceSkill` ADD CONSTRAINT `ServiceSkill_skillId_fkey` FOREIGN KEY (`skillId`) REFERENCES `Skill`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Technician` ADD CONSTRAINT `Technician_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `TechnicianSkill` ADD CONSTRAINT `TechnicianSkill_technicianId_fkey` FOREIGN KEY (`technicianId`) REFERENCES `Technician`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `TechnicianSkill` ADD CONSTRAINT `TechnicianSkill_skillId_fkey` FOREIGN KEY (`skillId`) REFERENCES `Skill`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `TechnicianAvailability` ADD CONSTRAINT `TechnicianAvailability_technicianId_fkey` FOREIGN KEY (`technicianId`) REFERENCES `Technician`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ServiceRequest` ADD CONSTRAINT `ServiceRequest_customerId_fkey` FOREIGN KEY (`customerId`) REFERENCES `Customer`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ServiceRequest` ADD CONSTRAINT `ServiceRequest_equipmentId_fkey` FOREIGN KEY (`equipmentId`) REFERENCES `Equipment`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ServiceRequest` ADD CONSTRAINT `ServiceRequest_serviceId_fkey` FOREIGN KEY (`serviceId`) REFERENCES `Service`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Appointment` ADD CONSTRAINT `Appointment_serviceRequestId_fkey` FOREIGN KEY (`serviceRequestId`) REFERENCES `ServiceRequest`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Appointment` ADD CONSTRAINT `Appointment_customerId_fkey` FOREIGN KEY (`customerId`) REFERENCES `Customer`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Appointment` ADD CONSTRAINT `Appointment_technicianId_fkey` FOREIGN KEY (`technicianId`) REFERENCES `Technician`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `JobCard` ADD CONSTRAINT `JobCard_serviceRequestId_fkey` FOREIGN KEY (`serviceRequestId`) REFERENCES `ServiceRequest`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `JobCard` ADD CONSTRAINT `JobCard_customerId_fkey` FOREIGN KEY (`customerId`) REFERENCES `Customer`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `JobCard` ADD CONSTRAINT `JobCard_equipmentId_fkey` FOREIGN KEY (`equipmentId`) REFERENCES `Equipment`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `JobCard` ADD CONSTRAINT `JobCard_serviceId_fkey` FOREIGN KEY (`serviceId`) REFERENCES `Service`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `JobAssignment` ADD CONSTRAINT `JobAssignment_jobCardId_fkey` FOREIGN KEY (`jobCardId`) REFERENCES `JobCard`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `JobAssignment` ADD CONSTRAINT `JobAssignment_technicianId_fkey` FOREIGN KEY (`technicianId`) REFERENCES `Technician`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `InspectionTemplate` ADD CONSTRAINT `InspectionTemplate_equipmentCategoryId_fkey` FOREIGN KEY (`equipmentCategoryId`) REFERENCES `EquipmentCategory`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `InspectionTemplateItem` ADD CONSTRAINT `InspectionTemplateItem_templateId_fkey` FOREIGN KEY (`templateId`) REFERENCES `InspectionTemplate`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Inspection` ADD CONSTRAINT `Inspection_jobCardId_fkey` FOREIGN KEY (`jobCardId`) REFERENCES `JobCard`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Inspection` ADD CONSTRAINT `Inspection_templateId_fkey` FOREIGN KEY (`templateId`) REFERENCES `InspectionTemplate`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Inspection` ADD CONSTRAINT `Inspection_technicianId_fkey` FOREIGN KEY (`technicianId`) REFERENCES `Technician`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `InspectionResult` ADD CONSTRAINT `InspectionResult_inspectionId_fkey` FOREIGN KEY (`inspectionId`) REFERENCES `Inspection`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `InspectionResult` ADD CONSTRAINT `InspectionResult_templateItemId_fkey` FOREIGN KEY (`templateItemId`) REFERENCES `InspectionTemplateItem`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `JobActivity` ADD CONSTRAINT `JobActivity_jobCardId_fkey` FOREIGN KEY (`jobCardId`) REFERENCES `JobCard`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Quotation` ADD CONSTRAINT `Quotation_previousVersionId_fkey` FOREIGN KEY (`previousVersionId`) REFERENCES `Quotation`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Quotation` ADD CONSTRAINT `Quotation_jobCardId_fkey` FOREIGN KEY (`jobCardId`) REFERENCES `JobCard`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Quotation` ADD CONSTRAINT `Quotation_customerId_fkey` FOREIGN KEY (`customerId`) REFERENCES `Customer`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Quotation` ADD CONSTRAINT `Quotation_equipmentId_fkey` FOREIGN KEY (`equipmentId`) REFERENCES `Equipment`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `QuotationItem` ADD CONSTRAINT `QuotationItem_quotationId_fkey` FOREIGN KEY (`quotationId`) REFERENCES `Quotation`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `QuotationItem` ADD CONSTRAINT `QuotationItem_inventoryItemId_fkey` FOREIGN KEY (`inventoryItemId`) REFERENCES `InventoryItem`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `InventoryItem` ADD CONSTRAINT `InventoryItem_supplierId_fkey` FOREIGN KEY (`supplierId`) REFERENCES `Supplier`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Purchase` ADD CONSTRAINT `Purchase_supplierId_fkey` FOREIGN KEY (`supplierId`) REFERENCES `Supplier`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `PurchaseItem` ADD CONSTRAINT `PurchaseItem_purchaseId_fkey` FOREIGN KEY (`purchaseId`) REFERENCES `Purchase`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `PurchaseItem` ADD CONSTRAINT `PurchaseItem_inventoryItemId_fkey` FOREIGN KEY (`inventoryItemId`) REFERENCES `InventoryItem`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `StockTransaction` ADD CONSTRAINT `StockTransaction_inventoryItemId_fkey` FOREIGN KEY (`inventoryItemId`) REFERENCES `InventoryItem`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `StockTransaction` ADD CONSTRAINT `StockTransaction_jobCardId_fkey` FOREIGN KEY (`jobCardId`) REFERENCES `JobCard`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `StockTransaction` ADD CONSTRAINT `StockTransaction_purchaseId_fkey` FOREIGN KEY (`purchaseId`) REFERENCES `Purchase`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `JobPart` ADD CONSTRAINT `JobPart_jobCardId_fkey` FOREIGN KEY (`jobCardId`) REFERENCES `JobCard`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `JobPart` ADD CONSTRAINT `JobPart_inventoryItemId_fkey` FOREIGN KEY (`inventoryItemId`) REFERENCES `InventoryItem`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `JobPart` ADD CONSTRAINT `JobPart_stockTransactionId_fkey` FOREIGN KEY (`stockTransactionId`) REFERENCES `StockTransaction`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Invoice` ADD CONSTRAINT `Invoice_jobCardId_fkey` FOREIGN KEY (`jobCardId`) REFERENCES `JobCard`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Invoice` ADD CONSTRAINT `Invoice_quotationId_fkey` FOREIGN KEY (`quotationId`) REFERENCES `Quotation`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Invoice` ADD CONSTRAINT `Invoice_customerId_fkey` FOREIGN KEY (`customerId`) REFERENCES `Customer`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Invoice` ADD CONSTRAINT `Invoice_equipmentId_fkey` FOREIGN KEY (`equipmentId`) REFERENCES `Equipment`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `InvoiceItem` ADD CONSTRAINT `InvoiceItem_invoiceId_fkey` FOREIGN KEY (`invoiceId`) REFERENCES `Invoice`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `InvoiceItem` ADD CONSTRAINT `InvoiceItem_inventoryItemId_fkey` FOREIGN KEY (`inventoryItemId`) REFERENCES `InventoryItem`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Payment` ADD CONSTRAINT `Payment_invoiceId_fkey` FOREIGN KEY (`invoiceId`) REFERENCES `Invoice`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Refund` ADD CONSTRAINT `Refund_invoiceId_fkey` FOREIGN KEY (`invoiceId`) REFERENCES `Invoice`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Refund` ADD CONSTRAINT `Refund_paymentId_fkey` FOREIGN KEY (`paymentId`) REFERENCES `Payment`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Warranty` ADD CONSTRAINT `Warranty_jobCardId_fkey` FOREIGN KEY (`jobCardId`) REFERENCES `JobCard`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Warranty` ADD CONSTRAINT `Warranty_customerId_fkey` FOREIGN KEY (`customerId`) REFERENCES `Customer`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Warranty` ADD CONSTRAINT `Warranty_equipmentId_fkey` FOREIGN KEY (`equipmentId`) REFERENCES `Equipment`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `WarrantyClaim` ADD CONSTRAINT `WarrantyClaim_warrantyId_fkey` FOREIGN KEY (`warrantyId`) REFERENCES `Warranty`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `WarrantyClaim` ADD CONSTRAINT `WarrantyClaim_serviceRequestId_fkey` FOREIGN KEY (`serviceRequestId`) REFERENCES `ServiceRequest`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `MaintenancePlan` ADD CONSTRAINT `MaintenancePlan_equipmentCategoryId_fkey` FOREIGN KEY (`equipmentCategoryId`) REFERENCES `EquipmentCategory`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `MaintenancePlan` ADD CONSTRAINT `MaintenancePlan_serviceId_fkey` FOREIGN KEY (`serviceId`) REFERENCES `Service`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `MaintenanceSchedule` ADD CONSTRAINT `MaintenanceSchedule_equipmentId_fkey` FOREIGN KEY (`equipmentId`) REFERENCES `Equipment`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `MaintenanceSchedule` ADD CONSTRAINT `MaintenanceSchedule_planId_fkey` FOREIGN KEY (`planId`) REFERENCES `MaintenancePlan`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Notification` ADD CONSTRAINT `Notification_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Notification` ADD CONSTRAINT `Notification_customerId_fkey` FOREIGN KEY (`customerId`) REFERENCES `Customer`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `CustomerFeedback` ADD CONSTRAINT `CustomerFeedback_jobCardId_fkey` FOREIGN KEY (`jobCardId`) REFERENCES `JobCard`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `CustomerFeedback` ADD CONSTRAINT `CustomerFeedback_customerId_fkey` FOREIGN KEY (`customerId`) REFERENCES `Customer`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

