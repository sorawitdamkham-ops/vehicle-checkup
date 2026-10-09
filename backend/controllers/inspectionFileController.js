const InspectionFile = require("../models/chk_InspectionFile");
const path = require("path");

module.exports = {
  async uploadFile(req, res) {
    try {
      if (!req.file) {
        return res.status(400).json({
          error: "No file uploaded",
        });
      }

      const { inspection_id, fileindex } = req.body;

      if (!inspection_id || !fileindex) {
        return res.status(400).json({
          error: "Inspection ID and File Index are required",
        });
      }

      const filePath = `uploads/${req.file.filename}`;

      const existingFileRecord = await InspectionFile.findOne({
        where: {
          inspection_id,
          file_index: fileindex,
        },
      });

      if (existingFileRecord) {
        existingFileRecord.file_path = filePath;
        existingFileRecord.uploaded_at = new Date();

        await existingFileRecord.save();

        return res.status(200).json({
          message: "File replaced successfully",
          data: existingFileRecord,
        });
      }

      const newFileRecord = await InspectionFile.create({
        inspection_id,
        file_path: filePath,
        file_index: fileindex,
        file_title: "",
        uploaded_at: new Date(),
      });

      return res.status(200).json({
        message: "File uploaded successfully",
        data: newFileRecord,
      });
    } catch (error) {
      console.error(error);

      return res.status(500).json({
        error: "Failed to save file path",
      });
    }
  },

  async updateTitle(req, res) {
    try {
      const { inspection_id, file_index, file_title } = req.body;

      let fileRecord = await InspectionFile.findOne({
        where: {
          inspection_id,
          file_index,
        },
      });

      if (!fileRecord) {
        fileRecord = await InspectionFile.create({
          inspection_id,
          file_index,
          file_title: file_title || "",
          file_path: "",
          uploaded_at: new Date(),
        });
      } else {
        fileRecord.file_title = file_title || "";
        await fileRecord.save();
      }

      return res.status(200).json({
        message: "Title updated successfully",
        data: fileRecord,
      });
    } catch (error) {
      console.error(error);

      return res.status(500).json({
        error: "Failed to update title",
      });
    }
  },

  async create(req, res) {
    try {
      const { inspection_id, file_path } = req.body;

      if (!inspection_id || !file_path) {
        return res
          .status(400)
          .json({ error: "inspection_id and file_path are required." });
      }

      const newFile = await InspectionFile.create({ inspection_id, file_path });
      res.status(201).json(newFile);
    } catch (error) {
      console.error("Error creating inspection file:", error);
      res.status(500).json({ error: "Internal server error" });
    }
  },

  async getAll(req, res) {
    try {
      const files = await InspectionFile.findAll();
      res.status(200).json(files);
    } catch (error) {
      console.error("Error fetching inspection files:", error);
      res.status(500).json({ error: "Internal server error" });
    }
  },

  async getById(req, res) {
    try {
      const { id } = req.params;
      const file = await InspectionFile.findByPk(id);

      if (!file) {
        return res.status(404).json({ error: "File not found" });
      }

      res.status(200).json(file);
    } catch (error) {
      console.error("Error fetching inspection file:", error);
      res.status(500).json({ error: "Internal server error" });
    }
  },
  async getByInspectionId(req, res) {
    try {
      const { inspection_id } = req.params;

      const files = await InspectionFile.findAll({
        where: { inspection_id },
      });

      if (files.length === 0) {
        return res
          .status(404)
          .json({ error: "No files found for the given inspection ID" });
      }

      res.status(200).json(files);
    } catch (error) {
      console.error("Error fetching inspection files:", error);
      res.status(500).json({ error: "Internal server error" });
    }
  },
};
