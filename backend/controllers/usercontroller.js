exports.getDept = (req, res) => {
  const dept = req.session.user?.dept;

  if (!dept) {
    return res.status(401).json({
      error: "Not authenticated",
    });
  }

  return res.json({ dept });
};
