require("dotenv").config();
const express = require("express");
const app = express();
const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");
const cookieParser = require("cookie-parser");
const userModel = require("./models/user");
const postModel = require("./models/post");
const bcrypt = require("bcrypt");
const path = require("path");
const multer = require("multer");
const upload = multer({ storage: multer.memoryStorage() });
const cloudinary = require("cloudinary").v2;
const { render } = require("ejs");
// const dotenv = require("dotenv")
// dotenv.config()
const port = process.env.PORT;

app.set("view engine", "ejs");
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());
// app.use(express.static(path.join(__dirname, "public")));

//Mongo db connection
const connectMongo = async (uri) => {
  await mongoose
    .connect(uri)
    .then(console.log("mongoDB connected successfully"))
    .catch((err) => console.log(err));
};
connectMongo(
  process.env.MONGO_URL
);

cloudinary.config({
  cloud_name:  process.env.CLOUD_NAME,
  api_key:process.env.CLOUD_API_KEY,
  api_secret:process.env.CLOUD_API_SECRET, 
});


app.get("/", (req, res) => {
  res.render("index");
});

app.post("/register", async (req, res) => {
  let { username, name, age, email, password } = req.body;
  let checkUser = await userModel.findOne({ email });
  if (checkUser) return res.send("user exists");

  bcrypt.genSalt(10, (err, salt) => {
    bcrypt.hash(password, salt, async (err, hash) => {
      let user = await userModel.create({
        username,
        name,
        age,
        email,
        password: hash,
      });
      const token = jwt.sign({ email: email, userid: user._id }, process.env.JWT_SECRET);
      res.cookie("token", token);
      res.redirect("/profile");
    });
  });
});

app.get("/profile", isLoggedIn, async (req, res) => {
  let user = await userModel
    .findOne({ email: req.user.email })
    .populate("posts");
  res.render("profile", { user });
});

app.get("/login", (req, res) => {
  res.render("login");
});

app.post("/login", async (req, res) => {
  let { email, password } = req.body;
  const user = await userModel.findOne({ email });
  if (!user) return res.send("something went wrong");
  bcrypt.compare(password, user.password, (err, result) => {
    if (result) {
      const token = jwt.sign({ email }, process.env.JWT_SECRET);
      res.cookie("token", token);
      return res.redirect("./profile");
    } else {
      return res.send("something went wrong");
    }
  });
});

app.get("/logout", (req, res) => {
  res.cookie("token", "");
  res.redirect("/login");
});

app.get("/explore", isLoggedIn, async (req, res) => {
  const posts = await postModel.find({}).populate("user");
  const currentUser = await userModel.find({ email: req.user.email });
  res.render("explore", { posts, currentUser });
});

app.get("/profile/upload", (req, res) => {
  res.render("profileUpload");
});

app.post("/upload", isLoggedIn, upload.single("image"), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).send("No file received");
    }

    const user = await userModel.findOne({ email: req.user.email });

    const result = await new Promise((resolve, reject) => {
      cloudinary.uploader.upload_stream(
        { folder: "profile_pics" },
        (error, result) => {
          if (error) reject(error);
          else resolve(result);
        }
      ).end(req.file.buffer);
    });

    user.profilePic = result.secure_url;
    await user.save();

    res.redirect("/profile");
  } catch (err) {
    console.error("UPLOAD ERROR:", err);
    res.status(500).send("Image upload failed");
  }
});



app.post("/post", isLoggedIn, async (req, res) => {
  let { content } = req.body;
  const user = await userModel.findOne({ email: req.user.email });
  const post = await postModel.create({
    user: user._id,
    content,
  });
  user.posts.push(post._id);
  await user.save();
  res.redirect("/profile");
});

app.get("/like/:id", isLoggedIn, async (req, res) => {
  const post = await postModel.findOne({ _id: req.params.id });
  const user = await userModel.findOne({ email: req.user.email });
  if (post.likes.indexOf(user._id) === -1) {
    post.likes.push(user._id);
    await post.save();
  } else {
    let pos = post.likes.indexOf(user._id);
    post.likes.splice(pos, 1);
    await post.save();
  }
  res.redirect("/profile");
});
app.get("/like/explore/:id", isLoggedIn, async (req, res) => {
  const post = await postModel.findOne({ _id: req.params.id });
  const user = await userModel.findOne({ email: req.user.email });
  if (post.likes.indexOf(user._id) === -1) {
    post.likes.push(user._id);
    await post.save();
  } else {
    let pos = post.likes.indexOf(user._id);
    post.likes.splice(pos, 1);
    await post.save();
  }
  res.redirect("/explore");
});
app.get("/delete/:id", isLoggedIn, async (req, res) => {
  const post = await postModel.findOneAndDelete({ _id: req.params.id });
  const user = await userModel.findOne({ _id: post.user });
  user.posts.splice(user.posts.indexOf(post._id), 1);
  await user.save();

  res.redirect("/profile");
});
app.get("/edit/:id", isLoggedIn, async (req, res) => {
  const post = await postModel.findOne({ _id: req.params.id });
  res.render("edit", { post });
});

app.post("/update/:id", isLoggedIn, async (req, res) => {
  const post = await postModel.findOneAndUpdate(
    { _id: req.params.id },
    { content: req.body.content }
  );
  res.redirect("/profile");
});

//API routes for frontend
app.get("/api/users", async (req, res) => {
  const users = await userModel.find({});
  res.send(users);
});
app.get("/api/user/:id", async (req, res) => {
  const user = await userModel
    .findOne({ _id: req.params.id })
    .populate("posts");
  res.send(user);
});

//protection ke liye middleware
function isLoggedIn(req, res, next) {
  if (!req.cookies.token) return res.redirect("/login");
  else {
    let data = jwt.verify(req.cookies.token, process.env.JWT_SECRET);
    req.user = data;
  }
  next();
}

app.listen(port, console.log(`app is working at port : ${port}`));
