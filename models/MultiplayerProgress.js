const mongoose=require('mongoose');
const schema=new mongoose.Schema({teamId:{type:mongoose.Schema.Types.ObjectId,required:true,unique:true},scene:{type:String,default:'GameScene'},positions:{type:mongoose.Schema.Types.Mixed,default:()=>({})},graveyard:{type:Boolean,default:false},reaction:{type:Number,default:0},laboratory:{type:Boolean,default:false},blood:{type:mongoose.Schema.Types.Mixed,default:null}},{timestamps:true});
module.exports=mongoose.model('MultiplayerProgress',schema);
