// Google Apps Script - ระบบฐานข้อมูลสุขภาพพระสงฆ์วัดวังหิน (Cloud Backend)
// สำหรับไปวางในเว็บ script.google.com ของ cheewabhibaln.wanghin@gmail.com

const FOLDER_NAME = "ฐานข้อมูลสุขภาพพระสงฆ์";

function doGet(e) {
  // ฟังก์ชันรองรับการดึงข้อมูล data.json จาก Google Drive ไปแสดงบนหน้าเว็บ
  try {
    const folder = getOrCreateFolder(FOLDER_NAME);
    const files = folder.getFilesByName("data.json");
    let content = "";
    
    if (files.hasNext()) {
      const file = files.next();
      content = file.getBlob().getDataAsString("UTF-8");
      
      // ค้นหาและจับคู่ไฟล์ในไดรฟ์เพื่อแปลงเป็น file_id อัตโนมัติ (ช่วยให้ดึงภาพสแกนจากไดรฟ์ได้โดยตรง)
      try {
        const dbData = JSON.parse(content);
        if (autoPatchFileIds(folder, dbData)) {
          content = JSON.stringify(dbData, null, 2);
        }
      } catch (err) {
        // ละเว้นหากโครงสร้างมีปัญหา
      }
    } else {
      // หากยังไม่มีไฟล์ข้อมูล ให้สร้างข้อมูลเริ่มต้นส่งกลับไป
      const defaultData = {
        monks: [],
        public_health: { general: [], vulnerable: [] }
      };
      content = JSON.stringify(defaultData, null, 2);
    }
    
    return ContentService.createTextOutput(content)
      .setMimeType(ContentService.MimeType.JSON); // อนุญาต CORS อัตโนมัติใน Apps Script
  } catch (err) {
    return ContentService.createTextOutput(JSON.stringify({ error: err.toString() }))
      .setMimeType(ContentService.MimeType.JSON);
  }
}

function doPost(e) {
  // ฟังก์ชันรองรับการบันทึกข้อมูลและการอัปโหลดภาพจากหน้าเว็บเข้า Google Drive
  try {
    const postData = JSON.parse(e.postData.contents);
    const folder = getOrCreateFolder(FOLDER_NAME);
    
    // 1. บันทึกข้อมูลประวัติ (save-database)
    if (postData.action === "save-database") {
      const files = folder.getFilesByName("data.json");
      if (files.hasNext()) {
        const file = files.next();
        file.setContent(JSON.stringify(postData.data, null, 2));
      } else {
        folder.createFile("data.json", JSON.stringify(postData.data, null, 2), "application/json");
      }
      return createJsonResponse({ status: "success", message: "บันทึกข้อมูลลง Google Drive สำเร็จ" });
    } 
    
    // 2. อัปโหลดภาพสแกนเอกสาร (upload-document)
    else if (postData.action === "upload-document") {
      const targetFolderName = postData.folder; // เช่น "1 พระภาวนาวชิราจารย์ วิ..."
      const filename = postData.filename;
      
      // แปลงข้อมูลไฟล์จาก Base64
      const fileBytes = Utilities.base64Decode(postData.fileBase64);
      const blob = Utilities.newBlob(fileBytes, postData.mimeType, filename);
      
      let targetFolder = folder;
      if (targetFolderName) {
        const subFolders = folder.getFoldersByName(targetFolderName);
        if (subFolders.hasNext()) {
          targetFolder = subFolders.next();
        } else {
          targetFolder = folder.createFolder(targetFolderName);
        }
      }
      
      // ลบไฟล์เดิมที่มีชื่อเดียวกันในโฟลเดอร์ปลายทางออกก่อนเพื่อไม่ให้ซ้ำซ้อน
      const existingFiles = targetFolder.getFilesByName(filename);
      while (existingFiles.hasNext()) {
        existingFiles.next().setTrashed(true);
      }
      
      // บันทึกไฟล์ลง Google Drive
      const file = targetFolder.createFile(blob);
      try {
        file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
      } catch (e) {
        // เผื่อเป็นบัญชีองค์กรที่ไม่สามารถแชร์ภายนอกได้
      }
      const relativePath = targetFolderName ? targetFolderName + "/" + filename : filename;
      
      return createJsonResponse({
        status: "success",
        file_name: filename,
        relative_path: relativePath,
        file_id: file.getId() // ส่งรหัสไฟล์ใน Google Drive กลับไปเพื่อให้หน้าเว็บแสดงผลได้
      });
    }
    
    return createJsonResponse({ status: "error", message: "คำสั่งไม่ถูกต้อง (Invalid action)" });
  } catch (err) {
    return createJsonResponse({ status: "error", message: err.toString() });
  }
}

// ค้นหาโฟลเดอร์หลัก หากไม่มีให้สร้างใหม่
function getOrCreateFolder(name) {
  const folders = DriveApp.getFoldersByName(name);
  if (folders.hasNext()) {
    return folders.next();
  } else {
    return DriveApp.createFolder(name);
  }
}

// ช่วยส่งผลลัพธ์กลับในรูปแบบ JSON พร้อมสิทธิ์ CORS
function createJsonResponse(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

// ฟังก์ชันสแกนและจับคู่แปลงเส้นทางรูปภาพเป็น Google Drive file_id อัตโนมัติ
function autoPatchFileIds(folder, dbData) {
  let updated = false;
  if (!dbData.monks) return false;
  
  dbData.monks.forEach(function(monk) {
    if (!monk.images) return;
    monk.images.forEach(function(img) {
      if (!img.file_id && img.relative_path) {
        const parts = img.relative_path.split('/');
        let file = null;
        if (parts.length === 2) {
          const subfolderName = parts[0];
          const fileName = parts[1];
          const subfolders = folder.getFoldersByName(subfolderName);
          if (subfolders.hasNext()) {
            const subfolder = subfolders.next();
            const files = subfolder.getFilesByName(fileName);
            if (files.hasNext()) {
              file = files.next();
            }
          }
        } else if (parts.length === 1) {
          const fileName = parts[0];
          const files = folder.getFilesByName(fileName);
          if (files.hasNext()) {
            file = files.next();
          }
        }
        
        if (file) {
          img.file_id = file.getId();
          try {
            file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
          } catch (e) {}
          updated = true;
        }
      }
    });
  });
  
  if (updated) {
    const files = folder.getFilesByName("data.json");
    if (files.hasNext()) {
      const file = files.next();
      file.setContent(JSON.stringify(dbData, null, 2));
    }
  }
  return updated;
}
