const mongoose = require("mongoose");
const userSchema = mongoose.Schema({
  username: String,
  name: String,
  email: String,
  age: Number,
  password: String,
  profilePic : {
    type : String,
    default:process.env.DEFAULT_PROFILE
  },
  posts: [
    {
      type: mongoose.Schema.Types.ObjectId,
      ref: "post",
    },
  ],
},{timestamps:true});

module.exports = mongoose.model("user", userSchema);
